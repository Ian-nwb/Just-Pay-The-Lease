import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'api.dart';
import 'json.dart';

enum Role { resident, landlord, manager, technician, business, other }

class AppUser {
  const AppUser(this.json);
  final Json json;

  String get id => json.id;
  String get firstName => json.str('firstName');
  String get lastName => json.str('lastName');
  String get name => '$firstName $lastName'.trim();
  String get email => json.str('email');
  String get phone => json.str('phone');
  List<String> get roles => json.strings('roles');

  Role get role => switch (json.str('role')) {
    'tenant' => Role.resident,
    'landlord' => Role.landlord,
    'business' => Role.business,
    'staff' => json.str('staffType') == 'technician' ? Role.technician : Role.manager,
    _ => Role.other,
  };
}

class Session {
  const Session({this.ready = false, this.user});

  /// False only while the saved sign-in is being read at launch.
  final bool ready;
  final AppUser? user;
  bool get signedIn => user != null;
}

/// The server asked for a code before finishing the sign-in.
class CodeNeeded {
  const CodeNeeded({required this.challenge, required this.byEmail});
  final String challenge;
  final bool byEmail;
}

class SessionController extends Notifier<Session> {
  static const _storage = FlutterSecureStorage(iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device));
  static const _tokenKey = 'session_token', _userKey = 'session_user';

  Api get _api => ref.read(apiProvider);

  /// Runs while the server still knows who this is. Set by the phone alerts.
  Future<void> Function()? beforeSignOut;

  @override
  Session build() {
    _api.onExpired = _clear;
    return const Session();
  }

  /// Picks up the saved sign-in. Without a connection the saved profile is used, so the app still opens.
  Future<void> restore() async {
    String? token, saved;
    try {
      token = await _storage.read(key: _tokenKey);
      saved = await _storage.read(key: _userKey);
    } catch (_) {
      // Unreadable storage (for example after moving to a new phone): sign in again.
    }
    if (token == null) {
      state = const Session(ready: true);
      return;
    }
    _api.token = token;
    try {
      await _setUser((await _api.get('/auth/me')).obj('user'));
    } on ApiError catch (error) {
      if (error.status == 401 || error.status == 403 || saved == null) {
        await _clear();
      } else {
        state = Session(ready: true, user: AppUser(Json.of(jsonDecode(saved))));
      }
    }
  }

  /// Returns null when signed in, or what is still needed.
  Future<CodeNeeded?> signIn(String email, String password) async =>
      _finish(await _api.post('/auth/login', {'email': email.trim(), 'password': password, 'client': 'mobile'}));

  Future<void> verifyCode(String challenge, String code) async =>
      _finish(await _api.post('/auth/2fa/verify', {'challengeToken': challenge, 'code': code.trim(), 'client': 'mobile'}));

  Future<void> resendCode(String challenge) => _api.post('/auth/2fa/resend', {'challengeToken': challenge});

  Future<void> signUp({required String email, required String password, required Map<String, Object?> details}) async {
    await _api.post('/auth/signup/tenant', {...details, 'email': email.trim(), 'password': password});
    await signIn(email, password);
  }

  Future<void> switchRole(String role) async => _finish(await _api.post('/auth/switch-role', {'role': role, 'client': 'mobile'}));

  Future<void> refresh() async => _setUser((await _api.get('/auth/me')).obj('user'));

  Future<void> updateProfile(Map<String, Object?> changes) async {
    await _api.patch('/auth/profile', changes);
    await refresh();
  }

  /// The server ends older sign-ins when the password changes, this one too, so it signs in again.
  Future<CodeNeeded?> changePassword(String current, String next) async {
    final email = state.user!.email;
    await _api.patch('/auth/change-password', {'currentPassword': current, 'newPassword': next});
    return signIn(email, next);
  }

  Future<void> signOut() async {
    await beforeSignOut?.call();
    try {
      await _api.post('/auth/logout');
    } on ApiError {
      // Signing out must work offline too.
    }
    await _clear();
  }

  Future<CodeNeeded?> _finish(Json result) async {
    if (result.flag('twoFactorRequired')) {
      return CodeNeeded(challenge: result.str('challengeToken'), byEmail: result.str('method') == 'email');
    }
    final token = result.str('token');
    if (token.isEmpty) throw const ApiError('Sign-in did not finish. Try again.');
    _api.token = token;
    await _storage.write(key: _tokenKey, value: token);
    await _setUser(result.obj('user'));
    return null;
  }

  Future<void> _setUser(Json user) async {
    if (user.id.isEmpty) throw const ApiError('Your profile could not be loaded. Try again.');
    state = Session(ready: true, user: AppUser(user));
    await _storage.write(key: _userKey, value: jsonEncode(user.raw));
  }

  Future<void> _clear() async {
    _api.token = null;
    state = const Session(ready: true);
    await _storage.delete(key: _tokenKey);
    await _storage.delete(key: _userKey);
  }
}

final sessionProvider = NotifierProvider<SessionController, Session>(SessionController.new);

/// Watch this in anything that loads personal data, so the next person to sign in never sees it.
final userIdProvider = Provider<String?>((ref) => ref.watch(sessionProvider.select((s) => s.user == null ? null : '${s.user!.id}/${s.user!.role.name}')));
