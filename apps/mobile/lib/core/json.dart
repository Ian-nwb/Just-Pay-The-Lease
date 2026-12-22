/// Reads the server's JSON without crashing on a missing or oddly typed field.
extension type const Json(Map<String, dynamic> raw) {
  static const empty = Json({});

  static Json of(Object? value) => value is Map ? Json(value.cast<String, dynamic>()) : empty;
  static List<Json> listOf(Object? value) => value is List ? value.whereType<Map>().map(of).toList() : const [];

  Object? operator [](String key) => raw[key];
  bool get isEmpty => raw.isEmpty;
  bool get isNotEmpty => raw.isNotEmpty;

  /// Some endpoints say `id`, others `_id`.
  String get id => str('id').isNotEmpty ? str('id') : str('_id');

  String str(String key, [String fallback = '']) {
    final value = raw[key];
    if (value == null || value is Map || value is List) return fallback;
    final text = value.toString();
    return text.isEmpty ? fallback : text;
  }

  num number(String key, [num fallback = 0]) => numberOrNull(key) ?? fallback;
  num? numberOrNull(String key) => switch (raw[key]) {
    final num value => value,
    final String value => num.tryParse(value),
    _ => null,
  };
  bool flag(String key) => raw[key] == true;
  DateTime? date(String key) => DateTime.tryParse(str(key));
  Json obj(String key) => of(raw[key]);
  List<Json> list(String key) => listOf(raw[key]);
  List<String> strings(String key) => switch (raw[key]) {
    final List<dynamic> values => values.whereType<String>().toList(),
    _ => const [],
  };
}
