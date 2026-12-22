import 'package:intl/intl.dart';

final _whole = NumberFormat('#,##0', 'en_PH'), _cents = NumberFormat('#,##0.00', 'en_PH');

String peso(num amount) => '₱${amount == amount.roundToDouble() ? _whole.format(amount) : _cents.format(amount)}';

/// Due dates and lease dates are calendar days in Manila, wherever the phone is.
DateTime calendarDay(DateTime value) => value.toUtc().add(const Duration(hours: 8));

String dayMonth(DateTime? value) => value == null ? '' : DateFormat('MMMM d').format(calendarDay(value));
String fullDate(DateTime? value) => value == null ? '' : DateFormat('MMMM d, y').format(calendarDay(value));
String monthName(DateTime? value) => value == null ? '' : DateFormat('MMMM').format(calendarDay(value));

String clock(DateTime value) => DateFormat('h:mm a').format(value.toLocal());

/// "8:20 AM" today, "Monday" this week, then "Dec 6".
String shortWhen(DateTime? value) {
  if (value == null) return '';
  final at = value.toLocal(), now = DateTime.now();
  final days = DateTime(now.year, now.month, now.day).difference(DateTime(at.year, at.month, at.day)).inDays;
  if (days <= 0) return clock(at);
  if (days == 1) return 'Yesterday';
  if (days < 7) return DateFormat('EEEE').format(at);
  return DateFormat(at.year == now.year ? 'MMM d' : 'MMM d, y').format(at);
}

/// A date for the API: 2027-01-04.
String isoDay(DateTime day) => DateFormat('yyyy-MM-dd').format(day);

String plural(num count, String one, [String? many]) => '${_whole.format(count)} ${count == 1 ? one : many ?? '${one}s'}';

String initials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  return (parts.length == 1 ? parts.first.substring(0, 1) : parts.first.substring(0, 1) + parts.last.substring(0, 1)).toUpperCase();
}

String capital(String text) => text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);
