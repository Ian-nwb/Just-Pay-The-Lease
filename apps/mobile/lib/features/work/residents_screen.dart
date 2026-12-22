import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/widgets.dart';
import 'contact_row.dart';
import 'work.dart';

class ResidentsScreen extends ConsumerStatefulWidget {
  const ResidentsScreen({super.key});
  @override
  ConsumerState<ResidentsScreen> createState() => _ResidentsScreenState();
}

class _ResidentsScreenState extends ConsumerState<ResidentsScreen> {
  final _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final owed = <String, num>{};
    for (final due in ref.watch(duesProvider).value ?? const <Due>[]) {
      if (due.open) owed.update(due.json.obj('tenant').id, (sum) => sum + due.left, ifAbsent: () => due.left);
    }
    return Scaffold(
      appBar: const PageHead('Residents'),
      body: Loaded(ref.watch(tenantsProvider), retry: () => ref.invalidate(tenantsProvider), builder: (all) {
        final words = _search.text.trim().toLowerCase();
        final people = all.where((p) => '${p.str('name')} ${p.str('unitLabel')} ${p.str('propertyName')}'.toLowerCase().contains(words)).toList();
        return RefreshIndicator(
          onRefresh: () => ref.refresh(tenantsProvider.future),
          child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.fromLTRB(22, 6, 22, 24 + MediaQuery.paddingOf(context).bottom), children: [
            if (all.length > 6) ...[Field('Find someone', controller: _search, hint: 'Name, unit or building', onChanged: (_) => setState(() {})), const SizedBox(height: 8)],
            if (people.isEmpty) EmptyNote(title: all.isEmpty ? 'No residents yet' : 'Nobody matches', body: all.isEmpty ? 'Add residents to your units on the JPTL website.' : 'Try a different name or unit.', top: 32),
            for (final p in people)
              RowItem(
                leading: Avatar(p.str('name')), title: p.str('name'), subtitle: p.str('unitLabel').isEmpty ? 'No unit yet' : '${p.str('unitLabel')}, ${p.str('propertyName')}',
                trailing: p.str('approvalStatus') == 'pending' ? const Tag('Approve', mood: Mood.wait) : (owed[p.id] ?? 0) > 0 ? Tag('Owes ${peso(owed[p.id]!)}', mood: Mood.bad) : null,
                onTap: () => showSheet<void>(context, title: 'Resident', builder: (_) => _Resident(p, owed[p.id] ?? 0)),
              ),
          ]),
        );
      }),
    );
  }
}

class _Resident extends ConsumerWidget {
  const _Resident(this.person, this.owed);
  final Json person;
  final num owed;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = person, emergency = p.obj('emergencyContact');
    Future<void> answer(String action) async {
      try {
        await ref.read(apiProvider).patch('/landlord/tenantdirectory/${p.id}/approval', {'action': action});
        ref.invalidate(tenantsProvider);
        if (!context.mounted) return;
        Navigator.pop(context);
        toast(context, action == 'approve' ? '${p.str('name')} approved.' : 'Turned down.');
      } catch (error) {
        if (context.mounted) toast(context, errorText(error));
      }
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      ContactRow(name: p.str('name'), note: p.str('email'), phone: p.str('phone'), personId: p.id, unitId: p.str('unitId').isEmpty ? null : p.str('unitId')),
      const Rule(space: 14),
      if (p.str('unitLabel').isNotEmpty) Fact('Home', '${p.str('unitLabel')}, ${p.str('propertyName')}'),
      if (p.number('monthlyRent') > 0) Fact('Rent', '${peso(p.number('monthlyRent'))} a month'),
      if (owed > 0) Fact('Owes', peso(owed), strong: true),
      if (p.date('leaseStart') != null) Fact('Since', fullDate(p.date('leaseStart'))),
      if (p.str('unitLabel').isNotEmpty) Fact('Lease ends', p.date('leaseEnd') == null ? 'No end date' : fullDate(p.date('leaseEnd'))),
      if (emergency.str('name').isNotEmpty) Fact('Emergency contact', '${emergency.str('name')} ${emergency.str('phone')}'),
      if (p.str('approvalStatus') == 'pending') ...[
        const SizedBox(height: 18),
        Btn('Approve', onTap: () => answer('approve')),
        const SizedBox(height: 10),
        Btn('Turn down', kind: BtnKind.danger, onTap: () => answer('reject')),
      ],
    ]);
  }
}
