import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../account/notifications_screen.dart';
import '../explore/search_sheet.dart';
import 'renewal_sheet.dart';
import 'unit_sheet.dart';
import 'work.dart';

/// Landlords and property managers: what needs an answer first, then the money, then the buildings.
class WorkHome extends ConsumerWidget {
  const WorkHome({super.key});

  Future<void> _refresh(WidgetRef ref) async {
    for (final provider in [duesProvider, jobsProvider, incomingBookingsProvider, buildingsProvider, tenantsProvider, renewalsProvider, notificationsProvider]) {
      ref.invalidate(provider);
    }
    await ref.read(duesProvider.future);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone, landlord = ref.watch(sessionProvider.select((s) => s.user?.role)) == Role.landlord;
    final dues = ref.watch(duesProvider), buildings = ref.watch(buildingsProvider), jobs = ref.watch(jobsProvider);
    return AnnotatedRegion(
      value: barsFor(context),
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: RefreshIndicator(
            onRefresh: () => _refresh(ref),
            child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(22, 12, 22, 32), children: [
              const TabTitle('Rentals', action: BellButton()),
              const SizedBox(height: 14),
              Loaded(dues, retry: () => _refresh(ref), builder: (all) => _ToCollect(all)),
              const SizedBox(height: 20),
              _NeedsYou(dues.value ?? const [], jobs.value ?? const [], loading: dues.isLoading && !dues.hasValue),
              const SizedBox(height: 8),
              RowItem(leading: AppIcon(Ic.wrench, color: t.link), title: 'Repairs', subtitle: switch ((jobs.value ?? const <Job>[]).where((j) => j.open).length) { 0 => 'None open', final n => '$n open' }, onTap: () => context.push('/work/repairs')),
              if (landlord) RowItem(leading: AppIcon(Ic.people, color: t.link), title: 'Residents', onTap: () => context.push('/work/residents')),
              if (landlord) RowItem(leading: AppIcon(Ic.calendar, color: t.link), title: 'Stay bookings', onTap: () => context.push('/work/bookings')),
              RowItem(leading: AppIcon(Ic.megaphone, color: t.link), title: 'Post building news', last: true, onTap: () => context.push('/work/news')),
              const SectionTitle('Buildings', top: 28, bottom: 4),
              Loaded(buildings, retry: () => ref.invalidate(buildingsProvider), builder: (all) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                if (all.isEmpty) Text(landlord ? 'Add your first building on the JPTL website.' : 'Your landlord hasn’t assigned you a building yet.', style: Type.body.copyWith(color: t.body)),
                for (final building in all) _Building(building),
              ])),
            ]),
          ),
        ),
      ),
    );
  }
}

class BellButton extends ConsumerWidget {
  const BellButton({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final alerts = ref.watch(unreadNotificationsProvider);
    return Transform.translate(
      offset: const Offset(10, 0),
      child: Stack(children: [
        IconBtn(Ic.bell, label: alerts > 0 ? 'Notifications, $alerts new' : 'Notifications', onTap: () => context.push('/notifications')),
        if (alerts > 0) Positioned(right: 9, top: 9, child: IgnorePointer(child: Container(width: 11, height: 11, decoration: BoxDecoration(color: context.tone.danger, shape: BoxShape.circle, border: Border.all(color: context.tone.app, width: 2))))),
      ]),
    );
  }
}

class _ToCollect extends StatelessWidget {
  const _ToCollect(this.dues);
  final List<Due> dues;

  @override
  Widget build(BuildContext context) {
    final open = dues.where((d) => d.open).toList(), total = open.fold<num>(0, (sum, d) => sum + d.left);
    final people = {for (final d in open) d.json.obj('tenant').id}.length, late = open.where((d) => d.late).length;
    return Material(
      color: Tone.indigo, borderRadius: BorderRadius.circular(18), clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push('/work/rent'),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 18, 14, 18),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                FittedBox(fit: BoxFit.scaleDown, child: Text(open.isEmpty ? 'All rent is in' : peso(total), style: const TextStyle(fontSize: 34, height: 1.15, fontWeight: FontWeight.w600, letterSpacing: -1.2, color: Tone.onBrand))),
                const SizedBox(height: 2),
                Text(open.isEmpty ? 'Nobody owes you anything' : 'still to come from ${plural(people, 'resident')}${late > 0 ? ', ${plural(late, 'bill')} late' : ''}', style: Type.small.copyWith(color: Tone.onBrandSoft)),
              ]),
            ),
            const AppIcon(Ic.next, color: Tone.onBrandSoft, size: 22),
          ]),
        ),
      ),
    );
  }
}

/// Everything waiting for an answer, in one list.
class _NeedsYou extends ConsumerWidget {
  const _NeedsYou(this.dues, this.jobs, {required this.loading});
  final List<Due> dues;
  final List<Job> jobs;
  final bool loading;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone;
    final bookings = (ref.watch(incomingBookingsProvider).value ?? const <Json>[]).where((b) => b.str('status') == 'pending');
    final renewals = ref.watch(renewalsProvider).value ?? const <(Json, Json)>[];
    Widget icon(Ic icon) => Container(width: 44, height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: t.soft, borderRadius: BorderRadius.circular(12)), child: AppIcon(icon, color: t.link, size: 22));
    final rows = <Widget>[
      for (final d in dues.where((d) => d.toCheck))
        RowItem(leading: icon(Ic.coins), title: '${d.who} ${d.cash ? 'is paying' : 'sent'} ${peso(d.sent)}', subtitle: '${d.unit}. ${d.cash ? 'Confirm when you have the cash' : 'Check the receipt'}', onTap: () => context.push('/work/rent/${d.id}')),
      for (final j in jobs.where((j) => j.status == 'submitted' || (j.status == 'acknowledged' && j.technicianName.isEmpty)))
        RowItem(leading: icon(Ic.wrench), title: j.title, subtitle: '${j.unit}. ${j.urgent ? 'Urgent, send' : 'Send'} someone', onTap: () => context.push('/work/repairs/${j.id}')),
      for (final b in bookings)
        RowItem(leading: icon(Ic.calendar), title: '${b.obj('tenant').str('name')} wants to stay', subtitle: '${b.obj('stay').str('title')}, ${dateSpan(b.date('checkIn') ?? DateTime.now(), b.date('checkOut') ?? DateTime.now())}', onTap: () => context.push('/work/bookings')),
      for (final (lease, request) in renewals)
        RowItem(leading: icon(Ic.file), title: '${lease.obj('tenant').str('name')} wants to renew', subtitle: '${lease.obj('unit').str('label')}, ${request.number('termMonths')} more months', onTap: () => openRenewal(context, ref, lease, request)),
    ];
    if (loading) return const SizedBox(height: 60);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      SectionTitle(rows.isEmpty ? 'Nothing needs you right now' : 'Needs you', top: 6, bottom: rows.isEmpty ? 0 : 2),
      ...rows,
    ]);
  }
}

/// A building and its doors: rented ones are filled in, empty ones are outlined.
class _Building extends ConsumerWidget {
  const _Building(this.building);
  final Json building;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone, units = building.list('units').where((u) => u['isActive'] != false).toList();
    final total = units.isNotEmpty ? units.length : building.number('totalUnits', building.number('unitsCount'));
    final rented = units.isNotEmpty ? units.where((u) => u.str('status') == 'occupied').length : building.number('occupiedUnits');
    return Padding(
      padding: const EdgeInsets.only(top: 14, bottom: 8),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
          Expanded(child: Text(building.str('name'), style: Type.strong.copyWith(color: t.ink, fontSize: 17))),
          Text(total == 0 ? 'No units' : '$rented of $total rented', style: Type.small.copyWith(color: t.body)),
        ]),
        Text(building.str('city'), style: Type.small.copyWith(color: t.muted)),
        if (units.isNotEmpty) ...[
          const SizedBox(height: 10),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final unit in units)
              Semantics(
                button: true, label: '${unit.str('label')}, ${unit.str('status') == 'occupied' ? 'rented to ${unit.str('tenantName')}' : 'empty'}', excludeSemantics: true,
                child: Material(
                  color: unit.str('status') == 'occupied' ? t.soft : t.surface,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: BorderSide(color: unit.str('status') == 'occupied' ? t.soft : t.strong)),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => openUnit(context, ref, building, unit),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 44, minWidth: 64),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                        child: Align(widthFactor: 1, heightFactor: 1, child: Text(unit.str('label').replaceFirst(RegExp(r'^Unit\s+', caseSensitive: false), ''), style: Type.strong.copyWith(color: unit.str('status') == 'occupied' ? t.link : t.muted))),
                      ),
                    ),
                  ),
                ),
              ),
          ]),
        ],
      ]),
    );
  }
}
