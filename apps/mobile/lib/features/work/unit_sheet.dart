import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'contact_row.dart';
import 'work.dart';

Future<void> openUnit(BuildContext context, WidgetRef ref, Json building, Json unit) => showSheet<void>(context, title: '${unit.str('label')}, ${building.str('name')}', builder: (_) => _Unit(unit));

class _Unit extends ConsumerWidget {
  const _Unit(this.unit);
  final Json unit;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tenant = (ref.watch(tenantsProvider).value ?? const <Json>[]).where((t) => t.str('unitId') == unit.id).firstOrNull;
    final rented = unit.str('status') == 'occupied', listed = unit.obj('listing').flag('published');
    final owed = (ref.watch(duesProvider).value ?? const <Due>[]).where((d) => d.open && d.json.obj('unit').id == unit.id).fold<num>(0, (sum, d) => sum + d.left);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (rented) ContactRow(name: unit.str('tenantName', tenant?.str('name') ?? 'Resident'), note: owed > 0 ? 'Owes ${peso(owed)}' : 'All paid', phone: tenant?.str('phone') ?? '', personId: unit.str('tenantId', tenant?.id ?? ''), unitId: unit.id)
      else Text(listed ? 'Empty, and listed on the Market.' : 'Empty, and not listed. Put it on the Market from the JPTL website.', style: Type.body.copyWith(color: context.tone.body)),
      const Rule(space: 14),
      Fact('Rent', '${peso(unit.number('monthlyRent'))} a month'),
      if (unit.flag('hasParking')) Fact('Parking ${unit.str('parkingSpot')}'.trim(), '${peso(unit.number('parkingFee'))} a month'),
      if (unit.number('bedrooms') > 0) Fact('Bedrooms', '${unit.number('bedrooms')}'),
      if (rented && unit.date('leaseEnd') != null) Fact('Lease ends', fullDate(unit.date('leaseEnd'))),
      if (rented && unit.date('leaseEnd') == null) const Fact('Lease ends', 'No end date'),
    ]);
  }
}
