import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../account/notifications_screen.dart';
import '../messages/inbox.dart';
import '../rent/rent.dart';
import '../repairs/tickets.dart';
import 'resident.dart';

class ResidentHome extends ConsumerWidget {
  const ResidentHome({super.key});

  Future<void> _refresh(WidgetRef ref) async {
    ref.invalidate(rentProvider);
    ref.invalidate(ticketsProvider);
    ref.invalidate(notificationsProvider);
    ref.read(inboxProvider.notifier).reload();
    ref.invalidate(dashProvider);
    await ref.read(dashProvider.future);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dash = ref.watch(dashProvider);
    if (!dash.hasValue) {
      return AnnotatedRegion(
        value: barsFor(context, onDark: !dash.hasError),
        child: Scaffold(body: dash.hasError ? Loaded(dash, retry: () => ref.invalidate(dashProvider), builder: (_) => const SizedBox()) : const _Skeleton()),
      );
    }
    final data = dash.requireValue;
    if (data.obj('unit').isEmpty) return _NoHome(onRefresh: () => _refresh(ref));

    final t = context.tone;
    final open = (ref.watch(ticketsProvider).value ?? const <Ticket>[]).where((ticket) => ticket.open).toList();
    final announcements = data.list('announcements');
    return AnnotatedRegion(
      value: barsFor(context, onDark: true),
      child: Scaffold(
        body: Stack(children: [
          // Pulling down shows indigo above the block, not a gap.
          Container(height: 320, color: Tone.indigo),
          RefreshIndicator(
            onRefresh: () => _refresh(ref),
            edgeOffset: MediaQuery.paddingOf(context).top,
            child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.zero, children: [
              _DoorPlate(data),
              Container(
                color: t.app,
                constraints: BoxConstraints(minHeight: MediaQuery.sizeOf(context).height * 0.6),
                padding: const EdgeInsets.fromLTRB(22, 22, 22, 32),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  if (open.isNotEmpty) ...[
                    _RepairNow(open.first),
                    if (open.length > 1) LinkBtn('See all ${open.length} open repairs', onTap: () => context.push('/repairs')) else const SizedBox(height: 22),
                  ],
                  const _Actions(),
                  const Rule(space: 20),
                  _LandlordRow(data.obj('landlord')),
                  if (announcements.isNotEmpty) ...[
                    const Rule(space: 20),
                    RowItem(
                      title: announcements.first.str('title'), subtitle: announcements.first.str('content', announcements.first.str('body')),
                      leading: AppIcon(Ic.megaphone, color: t.link), last: true, onTap: () => context.push('/announcements'),
                    ),
                  ],
                ]),
              ),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// The indigo block: the unit number like the plate on the door, and what is owed.
class _DoorPlate extends ConsumerWidget {
  const _DoorPlate(this.data);
  final Json data;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final property = data.obj('property'), city = property.str('city').replaceFirst(RegExp(r' City$'), '');
    final unit = data.obj('unit').str('label').replaceFirst(RegExp(r'^(unit|room|door|apt\.?)\s+', caseSensitive: false), '');
    final alerts = ref.watch(unreadNotificationsProvider);
    const soft = TextStyle(fontSize: 15, height: 1.35, color: Tone.onBrandSoft);
    return Container(
      color: Tone.indigo,
      padding: EdgeInsets.fromLTRB(22, MediaQuery.paddingOf(context).top + 8, 22, 24),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text([property.str('name'), city].where((s) => s.isNotEmpty).join(', '), maxLines: 1, overflow: TextOverflow.ellipsis, style: soft.copyWith(fontSize: 16))),
          Transform.translate(
            offset: const Offset(10, 0),
            child: Stack(children: [
              IconBtn(Ic.bell, label: alerts > 0 ? 'Notifications, $alerts new' : 'Notifications', color: Tone.onBrand, onTap: () => context.push('/notifications')),
              if (alerts > 0) Positioned(right: 9, top: 9, child: IgnorePointer(child: Container(width: 11, height: 11, decoration: BoxDecoration(color: const Color(0xFFFBBF24), shape: BoxShape.circle, border: Border.all(color: Tone.indigo, width: 2))))),
            ]),
          ),
        ]),
        const SizedBox(height: 2),
        Semantics(
          header: true, label: data.obj('unit').str('label'), excludeSemantics: true,
          child: SizedBox(
            width: double.infinity, height: 112,
            child: FittedBox(
              fit: BoxFit.scaleDown, alignment: Alignment.centerLeft,
              child: Transform.translate(
                offset: const Offset(-5, 0),
                child: Text(unit, maxLines: 1, textScaler: TextScaler.noScaling, style: const TextStyle(fontSize: 112, height: 1, fontWeight: FontWeight.w600, letterSpacing: -6.1, color: Tone.onBrand)),
              ),
            ),
          ),
        ),
        const SizedBox(height: 22),
        const _RentLine(),
      ]),
    );
  }
}

class _RentLine extends ConsumerWidget {
  const _RentLine();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(rentProvider), rent = value.value;
    const big = TextStyle(fontSize: 24, height: 1.2, fontWeight: FontWeight.w600, color: Tone.onBrand);
    const soft = TextStyle(fontSize: 15, height: 1.35, color: Tone.onBrandSoft);
    if (rent == null) {
      return SizedBox(
        height: 54,
        child: value.hasError
            ? Row(children: [const Expanded(child: Text('Your rent didn’t load.', style: soft)), Btn('Try again', kind: BtnKind.white, expand: false, onTap: () => ref.invalidate(rentProvider))])
            : const Align(alignment: Alignment.centerLeft, child: Text('Loading your rent…', style: soft)),
      );
    }
    final bill = rent.openBill, nothing = rent.amountDue <= 0;
    final (note, button) = switch (bill) {
      _ when nothing => ('Nothing to pay right now', null),
      final b? when b.inReview => ('Receipt sent, being checked', null),
      final b? when b.rejected => ('Receipt not accepted. Send a new one', 'Pay rent'),
      final b? when b.late => ('Rent was due ${dayMonth(b.due)}', 'Pay rent'),
      _ => ('Rent due ${dayMonth(rent.dueDate)}', 'Pay rent'),
    };
    return Row(children: [
      Expanded(
        child: MergeSemantics(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(nothing ? 'All paid' : peso(rent.amountDue), style: big),
            Text(note, style: soft),
          ]),
        ),
      ),
      const SizedBox(width: 16),
      if (button != null) Btn(button, kind: BtnKind.white, expand: false, onTap: () => context.push('/pay')),
    ]);
  }
}

class _RepairNow extends StatelessWidget {
  const _RepairNow(this.ticket);
  final Ticket ticket;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return InkWell(
      onTap: () => context.push('/repairs/${ticket.id}'),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
          Expanded(child: Text(ticket.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: Type.section.copyWith(color: t.ink))),
          const SizedBox(width: 12),
          Text(ticket.statusLabel, style: Type.small.copyWith(color: t.link, fontWeight: FontWeight.w500)),
        ]),
        const SizedBox(height: 10),
        RepairSteps(ticket.step),
        const SizedBox(height: 10),
        Text(ticket.sentence, style: Type.small.copyWith(color: t.body)),
      ]),
    );
  }
}

class _Actions extends StatelessWidget {
  const _Actions();

  @override
  Widget build(BuildContext context) {
    Widget tile(Ic icon, String label, String path) => Expanded(
      child: Material(
        color: context.tone.sunk, borderRadius: BorderRadius.circular(14), clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push(path),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              AppIcon(icon, color: context.tone.link),
              const SizedBox(height: 10),
              Text(label, style: TextStyle(fontSize: 15, height: 1.25, fontWeight: FontWeight.w500, color: context.tone.ink)),
            ]),
          ),
        ),
      ),
    );
    return IntrinsicHeight(
      child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        tile(Ic.wrench, 'Report a repair', '/repairs/new'), const SizedBox(width: 10),
        tile(Ic.file, 'Lease and papers', '/papers'), const SizedBox(width: 10),
        tile(Ic.calendar, 'Payment history', '/payments'),
      ]),
    );
  }
}

class _LandlordRow extends ConsumerWidget {
  const _LandlordRow(this.landlord);
  final Json landlord;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final name = landlord.str('name', 'Your landlord');
    final thread = (ref.watch(inboxProvider).value ?? const <InboxItem>[]).where((item) => item.kind == 'thread' && item.otherId == landlord.id).firstOrNull;
    return RowItem(
      leading: Avatar(name), title: name, subtitle: thread?.preview ?? 'Your landlord', unread: (thread?.unread ?? 0) > 0, last: true,
      onTap: () async {
        if (thread != null) {
          context.push(thread.path);
          return;
        }
        // First message: the server needs to know which unit it is about.
        try {
          final contact = (await ref.read(contactsProvider.future)).where((person) => person.id == landlord.id).firstOrNull;
          if (!context.mounted) return;
          if (contact == null) {
            context.go('/messages');
          } else {
            context.push(newChatPath(contact));
          }
        } catch (error) {
          if (context.mounted) toast(context, errorText(error));
        }
      },
    );
  }
}

/// Signed in, but not renting anything through JPTL yet.
class _NoHome extends StatelessWidget {
  const _NoHome({required this.onRefresh});
  final Future<void> Function() onRefresh;

  @override
  Widget build(BuildContext context) => AnnotatedRegion(
    value: barsFor(context),
    child: Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: onRefresh,
          child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(22, 12, 22, 24), children: [
            const TabTitle('My home'),
            const SizedBox(height: 10),
            Text('Your rent, repairs and lease show up here once a landlord adds you to a unit. They’ll need the email you signed up with.', style: Type.body.copyWith(color: context.tone.body)),
            const SizedBox(height: 22),
            Btn('Find a home', onTap: () => context.go('/explore')),
            const SizedBox(height: 20),
            RowItem(leading: AppIcon(Ic.calendar, color: context.tone.link), title: 'Your bookings', onTap: () => context.push('/bookings')),
            RowItem(leading: AppIcon(Ic.save, color: context.tone.link), title: 'Saved places', last: true, onTap: () => context.push('/saved')),
          ]),
        ),
      ),
    ),
  );
}

class _Skeleton extends StatelessWidget {
  const _Skeleton();
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Loading your home',
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Container(height: 270 + MediaQuery.paddingOf(context).top, color: Tone.indigo),
      Padding(
        padding: const EdgeInsets.all(22),
        child: Column(children: [
          for (final height in const [70.0, 100.0, 60.0]) Container(height: height, margin: const EdgeInsets.only(bottom: 22), decoration: BoxDecoration(color: context.tone.sunk, borderRadius: BorderRadius.circular(14))),
        ]),
      ),
    ]),
  );
}
