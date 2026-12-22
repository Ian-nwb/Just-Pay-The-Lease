import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/widgets.dart';

/// One month's bill.
class Bill {
  const Bill(this.json);
  final Json json;

  String get id => json.str('paymentId', json.id);
  String get period => json.str('period').replaceFirst(RegExp('^Rent Due ', caseSensitive: false), '');
  num get amount => json.number('amount');
  num get left => json.numberOrNull('outstandingBalance') ?? amount - json.number('paidAmount');
  DateTime? get due => json.date('dueDate');
  bool get paid => json.str('status') == 'paid';
  bool get open => const ['pending', 'overdue', 'partially_paid'].contains(json.str('status')) && left > 0;
  bool get inReview => open && json.str('reviewStatus') == 'pending_review';
  bool get rejected => open && json.str('reviewStatus') == 'rejected';
  String get rejection => json.str('rejectionReason');

  bool get late {
    if (due == null || !open) return false;
    final today = calendarDay(DateTime.now()), day = calendarDay(due!);
    return DateTime.utc(day.year, day.month, day.day).isBefore(DateTime.utc(today.year, today.month, today.day));
  }

  (String, Mood) get label => switch (this) {
    _ when paid => ('Paid', Mood.good),
    _ when inReview => ('Being checked', Mood.wait),
    _ when rejected => ('Not accepted', Mood.bad),
    _ when json.number('paidAmount') > 0 && open => ('Partly paid', Mood.wait),
    _ when late => ('Late', Mood.bad),
    _ when open => ('Due', Mood.wait),
    _ => (capital(json.str('status').replaceAll('_', ' ')), Mood.plain),
  };
}

class Rent {
  Rent(this.json);
  final Json json;

  Json get statement => json.obj('currentStatement');
  Json get summary => json.obj('summary');
  late final List<Bill> bills = [for (final item in json.list('history')) if (item.str('status') != 'draft') Bill(item)];

  /// The oldest bill that still needs paying.
  late final Bill? openBill = () {
    final open = bills.where((bill) => bill.open).toList()..sort((a, b) => (a.due ?? DateTime(9999)).compareTo(b.due ?? DateTime(9999)));
    return open.firstOrNull;
  }();

  num get amountDue => openBill?.left ?? statement.number('totalMonthlyDue');
  DateTime? get dueDate => openBill?.due ?? statement.date('dueDate');
}

final rentProvider = FutureProvider.autoDispose<Rent>((ref) async {
  ref.watch(userIdProvider);
  return Rent((await ref.watch(apiProvider).get('/tenant/payments')).obj('data'));
});

final payOptionsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  ref.watch(userIdProvider);
  return (await ref.watch(apiProvider).get('/tenant/payments/options')).list('data');
});
