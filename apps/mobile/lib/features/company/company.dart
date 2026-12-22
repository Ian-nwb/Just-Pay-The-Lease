import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/json.dart';
import '../../core/session.dart';

/// Everything a company sees about the land it leases, in one answer.
class Company {
  const Company(this.json);
  final Json json;

  List<Json> get leases => json.list('leases');
  List<Json> get bills => json.list('bills');
  List<Json> get permits => json.list('permits');
  List<Json> get documents => json.list('documents');
  num get toPay => json.obj('summary').number('toPay');
  num get overdue => json.obj('summary').number('overdue');

  Json lease(String id) => leases.where((l) => l.id == id).firstOrNull ?? Json.empty;
  Json lessorOf(Json lease) => json.list('lessors').where((l) => l.id == lease.str('lessorId')).firstOrNull ?? Json.empty;

  /// A payment for this bill that the owner hasn't confirmed yet.
  Json? waiting(Json bill) => json.list('proofs').where((p) => p.str('billId') == bill.id && p.str('status') == 'pending').firstOrNull;
  Json? refused(Json bill) => waiting(bill) != null ? null : json.list('proofs').where((p) => p.str('billId') == bill.id && p.str('status') == 'rejected').firstOrNull;
  List<Json> get openBills => bills.where((b) => b.number('balance') > 0).toList()..sort((a, b) => a.str('dueDate').compareTo(b.str('dueDate')));
}

final companyProvider = FutureProvider.autoDispose<Company>((ref) async {
  ref.watch(userIdProvider);
  return Company((await ref.watch(apiProvider).get('/business')).obj('data'));
});

const permitNames = {'business_permit': 'Business permit', 'fire_safety': 'Fire safety certificate', 'locational_clearance': 'Locational clearance', 'building_permit': 'Building permit', 'occupancy_permit': 'Occupancy permit', 'ecc': 'Environmental certificate', 'insurance': 'Insurance', 'other': 'Permit'};
