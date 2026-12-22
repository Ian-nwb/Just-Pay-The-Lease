import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../repairs/tickets.dart';

/// Data for the people who run the buildings: landlords, property managers and technicians.
/// The server only returns what each account may see.

Role? _role(Ref ref) {
  ref.watch(userIdProvider);
  return ref.read(sessionProvider).user?.role;
}

/// One resident's bill, from the landlord's side.
class Due {
  const Due(this.json);
  final Json json;

  String get id => json.str('paymentId', json.id);
  String get who => json.str('tenantName', 'Former resident');
  String get unit => json.str('unitLabel');
  String get building => json.str('propertyName');
  String get period => json.str('period').replaceFirst(RegExp('^Rent Due ', caseSensitive: false), '');
  num get amount => json.number('amount');
  num get left => json.numberOrNull('outstandingBalance') ?? amount;
  num get sent => json.numberOrNull('submittedAmount') ?? left;
  DateTime? get due => json.date('dueDate');
  bool get paid => json.str('status') == 'paid';
  bool get toCheck => !paid && json.str('reviewStatus') == 'pending_review';
  bool get open => !paid && left > 0 && const ['pending', 'overdue', 'partially_paid'].contains(json.str('status'));
  bool get cash => json.str('paymentChannel') == 'onsite';
  bool get late => open && (json.flag('isOverdue') || json.str('status') == 'overdue');

  /// Older than this month's Manila calendar.
  int get daysLate {
    if (!late || due == null) return 0;
    final today = calendarDay(DateTime.now()), day = calendarDay(due!);
    return DateTime.utc(today.year, today.month, today.day).difference(DateTime.utc(day.year, day.month, day.day)).inDays;
  }
}

final duesProvider = FutureProvider.autoDispose<List<Due>>((ref) async {
  final role = _role(ref);
  if (role != Role.landlord && role != Role.manager) return const [];
  return [for (final item in (await ref.watch(apiProvider).get('/landlord/rentroll')).list('data')) Due(item)];
});

class Job extends Ticket {
  const Job(super.json, {this.me = ''});

  /// The name of whoever is looking, so their own jobs say "You".
  final String me;
  String get unit => json.str('unitLabel');
  String get building => json.str('propertyName');
  String get who => json.str('tenantName');
  bool get urgent => const ['emergency', 'high'].contains(json.str('priority'));
  String get phone => json.str('tenantPhone', json.obj('tenant').str('phone'));

  String get _with => technicianName == me ? 'Assigned to you' : 'With $technicianName';

  /// The same steps as the resident sees, in the words of whoever does the work.
  @override
  String get sentence => switch (status) {
    'submitted' => 'New, nobody assigned',
    'acknowledged' => technicianName.isEmpty ? 'Seen, nobody assigned' : _with,
    'in_progress' => [technicianName.isEmpty ? 'Being fixed' : _with, eta].where((s) => s.isNotEmpty).join(', '),
    _ => statusLabel,
  };
}

final jobsProvider = FutureProvider.autoDispose<List<Job>>((ref) async {
  final role = _role(ref);
  if (role != Role.landlord && role != Role.manager && role != Role.technician) return const [];
  final me = ref.watch(sessionProvider.select((s) => s.user?.name ?? ''));
  return [for (final item in (await ref.watch(apiProvider).get('/landlord/tickets')).list('data')) Job(item, me: me)];
});

final incomingBookingsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  final role = _role(ref);
  if (role != Role.landlord && role != Role.manager && role != Role.business) return const [];
  return (await ref.watch(apiProvider).get('/market/bookings/incoming')).list('data');
});

/// Buildings with their units. Managers get the same buildings without unit details.
final buildingsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  final role = _role(ref), api = ref.watch(apiProvider);
  return switch (role) {
    Role.landlord => (await api.get('/landlord/properties')).list('data'),
    Role.manager || Role.technician => (await api.get('/staff/dashboard')).obj('data').obj('dashboard').list('propertyBreakdown'),
    _ => const <Json>[],
  };
});

final tenantsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  if (_role(ref) != Role.landlord) return const [];
  return (await ref.watch(apiProvider).get('/landlord/tenantdirectory')).list('data');
});

/// Requests to renew that still need an answer: the lease it belongs to, and the request.
final renewalsProvider = FutureProvider.autoDispose<List<(Json, Json)>>((ref) async {
  if (_role(ref) != Role.landlord) return const [];
  final leases = (await ref.watch(apiProvider).get('/landlord/lease-extensions')).obj('data').list('extensions');
  return [for (final lease in leases) for (final request in lease.list('extensionRequests')) if (request.str('status') == 'pending') (lease, request)];
});
