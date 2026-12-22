import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';
import 'package:http_parser/http_parser.dart';
import 'package:image_picker/image_picker.dart';

import 'config.dart';
import 'json.dart';

class ApiError implements Exception {
  const ApiError(this.message, {this.status = 0});
  final String message;

  /// 0 when the server could not be reached.
  final int status;
  bool get offline => status == 0;

  @override
  String toString() => message;
}

/// What to tell someone when something failed.
String errorText(Object error) => error is ApiError ? error.message : 'Something went wrong. Try again.';

class Api {
  Api([http.Client? client]) : _http = client ?? _client();

  /// Node closes a quiet connection after 5 seconds, so the app lets go of it first.
  static http.Client _client() => IOClient(HttpClient()
    ..idleTimeout = const Duration(seconds: 4)
    ..connectionTimeout = const Duration(seconds: 15));

  final http.Client _http;
  String? token;

  /// Called when the server no longer accepts the saved sign-in.
  void Function()? onExpired;

  Uri _uri(String path, [Map<String, Object?>? query]) {
    final values = {
      for (final MapEntry(:key, :value) in (query ?? const {}).entries)
        if (value != null && '$value'.isNotEmpty) key: '$value',
    };
    return Uri.parse('${Config.apiUrl}$path').replace(queryParameters: values.isEmpty ? null : values);
  }

  Map<String, String> get _auth => {'Accept': 'application/json', if (token != null) 'Authorization': 'Bearer $token'};

  Future<Json> get(String path, {Map<String, Object?>? query}) => _json(http.Request('GET', _uri(path, query)));
  Future<Json> post(String path, [Map<String, Object?> body = const {}]) => _write('POST', path, body);
  Future<Json> put(String path, [Map<String, Object?> body = const {}]) => _write('PUT', path, body);
  Future<Json> patch(String path, [Map<String, Object?> body = const {}]) => _write('PATCH', path, body);
  Future<Json> delete(String path) => _json(http.Request('DELETE', _uri(path)));

  Future<Json> _write(String method, String path, Map<String, Object?> body) => _json(
    http.Request(method, _uri(path))
      ..headers['Content-Type'] = 'application/json'
      ..body = jsonEncode(body),
  );

  /// Sends a form with photos or files attached under [field].
  Future<Json> upload(
    String path, {
    String method = 'POST',
    Map<String, Object?> fields = const {},
    required String field,
    required List<XFile> files,
  }) async {
    final request = http.MultipartRequest(method, _uri(path));
    fields.forEach((key, value) {
      if (value != null) request.fields[key] = '$value';
    });
    for (final file in files) {
      final bytes = await file.readAsBytes();
      request.files.add(http.MultipartFile.fromBytes(field, bytes, filename: file.name, contentType: _mediaType(file, bytes)));
    }
    return _json(request, timeout: const Duration(seconds: 90));
  }

  Future<Uint8List> bytes(String path) async {
    final response = await _send(http.Request('GET', _uri(path)), const Duration(seconds: 60));
    if (response.statusCode >= 400) throw _failure(response);
    return response.bodyBytes;
  }

  /// Server-sent events. Cancelling the subscription closes the connection.
  Future<Stream<Json>> events(String path) async {
    final request = http.Request('GET', _uri(path))..headers.addAll({..._auth, 'Accept': 'text/event-stream'});
    final response = await _http.send(request).timeout(const Duration(seconds: 20));
    if (response.statusCode != 200) {
      unawaited(response.stream.drain<void>());
      throw ApiError('Live updates are unavailable.', status: response.statusCode);
    }
    return response.stream.transform(utf8.decoder).transform(const LineSplitter()).where((line) => line.startsWith('data:')).map((line) {
      try {
        return Json.of(jsonDecode(line.substring(5).trim()));
      } on FormatException {
        return Json.empty;
      }
    });
  }

  Future<Json> _json(http.BaseRequest request, {Duration timeout = const Duration(seconds: 25)}) async {
    final response = await _send(request, timeout);
    if (response.statusCode >= 400) throw _failure(response);
    if (response.body.isEmpty) return Json.empty;
    try {
      return Json.of(jsonDecode(utf8.decode(response.bodyBytes)));
    } on FormatException {
      throw ApiError('The server sent something unexpected. Try again.', status: response.statusCode);
    }
  }

  Future<http.Response> _send(http.BaseRequest request, Duration timeout) async {
    request.headers.addAll(_auth);
    final sentWith = token;
    try {
      final response = await _receive(request, timeout);
      // A wrong current password is also a 401, but the sign-in itself is still good.
      final passwordCheck = request.url.path.endsWith('/auth/change-password');
      if (response.statusCode == 401 && !passwordCheck && sentWith != null && sentWith == token) onExpired?.call();
      return response;
    } on TimeoutException {
      throw const ApiError('JPTL is taking too long to answer. Try again.');
    } on http.ClientException {
      throw const ApiError('Can’t reach JPTL. Check your connection and try again.');
    }
  }

  /// Phones drop connections all the time. A read is tried once more; a write never is, so nothing is sent twice.
  Future<http.Response> _receive(http.BaseRequest request, Duration timeout) async {
    Future<http.Response> attempt(http.BaseRequest r) async => http.Response.fromStream(await _http.send(r).timeout(timeout)).timeout(timeout);
    try {
      return await attempt(request);
    } on http.ClientException {
      if (request.method != 'GET') rethrow;
      return attempt(http.Request('GET', request.url)..headers.addAll(request.headers));
    }
  }

  static ApiError _failure(http.Response response) {
    var message = '';
    try {
      message = Json.of(jsonDecode(utf8.decode(response.bodyBytes))).str('message');
    } on FormatException {
      // Not JSON: an error page from something in between.
    }
    if (message.isEmpty) {
      message = switch (response.statusCode) {
        401 => 'Sign in to continue.',
        403 => 'Your account can’t do that.',
        404 => 'That’s no longer available.',
        413 => 'That file is too large.',
        429 => 'Too many tries. Wait a few minutes, then try again.',
        _ => 'Something went wrong on our side. Try again.',
      };
    }
    return ApiError(message, status: response.statusCode);
  }

  /// The server checks a file's type, and phones often don't say what it is.
  static MediaType _mediaType(XFile file, Uint8List bytes) {
    bool starts(List<int> signature, [int at = 0]) =>
        bytes.length >= at + signature.length && [for (var i = 0; i < signature.length; i++) bytes[at + i] == signature[i]].every((ok) => ok);
    if (starts([0xFF, 0xD8])) return MediaType('image', 'jpeg');
    if (starts([0x89, 0x50, 0x4E, 0x47])) return MediaType('image', 'png');
    if (starts([0x25, 0x50, 0x44, 0x46])) return MediaType('application', 'pdf');
    if (starts([0x57, 0x45, 0x42, 0x50], 8)) return MediaType('image', 'webp');
    final given = file.mimeType;
    return given == null ? MediaType('application', 'octet-stream') : MediaType.parse(given);
  }
}

final apiProvider = Provider<Api>((ref) => Api());
