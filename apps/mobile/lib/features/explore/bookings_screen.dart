import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'search_sheet.dart';

final bookingsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  ref.watch(userIdProvider);
  return (await ref.watch(apiProvider).get('/market/bookings/mine')).list('data');
});

(String, Mood) bookingStatus(String status) => switch (status) {
  'approved' => ('Accepted', Mood.good),
  'declined' => ('Declined', Mood.bad),
  'cancelled' => ('Cancelled', Mood.plain),
  _ => ('Waiting for the host', Mood.wait),
};

class BookingsScreen extends ConsumerWidget {
  const BookingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: const PageHead('Your bookings'),
    body: Loaded(ref.watch(bookingsProvider), retry: () => ref.invalidate(bookingsProvider), builder: (items) => RefreshIndicator(
      onRefresh: () => ref.refresh(bookingsProvider.future),
      child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.fromLTRB(22, 6, 22, 24 + MediaQuery.paddingOf(context).bottom), children: [
        if (items.isEmpty) EmptyNote(title: 'No bookings yet', body: 'When you ask to book a stay, you can follow it here.', button: 'Find a stay', onTap: () => context.go('/explore')),
        for (final item in items) _BookingCard(item),
      ]),
    )),
  );
}

class _BookingCard extends ConsumerWidget {
  const _BookingCard(this.booking);
  final Json booking;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone, stay = booking.obj('stay');
    final (label, mood) = bookingStatus(booking.str('status'));
    final from = booking.date('checkIn'), to = booking.date('checkOut');
    final today = calendarDay(DateTime.now()), upcoming = from != null && !from.isBefore(DateTime.utc(today.year, today.month, today.day));
    final canCancel = upcoming && const ['pending', 'approved'].contains(booking.str('status'));
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 16),
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: t.line))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        InkWell(
          onTap: stay.flag('available') ? () => context.push('/listing/stay/${stay.id}') : null,
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Photo(stay.str('thumbnailUrl'), width: 92, height: 92, radius: 12),
            const SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tag(label, mood: mood),
                const SizedBox(height: 6),
                Text(stay.str('title', 'Stay'), style: Type.strong.copyWith(color: t.ink)),
                if (from != null && to != null) Text('${dateSpan(from, to)}, ${plural(booking.number('guests', 1), 'guest')}', style: Type.small.copyWith(color: t.body)),
                Text('${peso(booking.number('totalPrice'))} for ${plural(booking.number('nights', 1), 'night')}', style: Type.small.copyWith(color: t.body)),
              ]),
            ),
          ]),
        ),
        if (canCancel)
          Align(
            alignment: Alignment.centerRight,
            child: LinkBtn('Cancel booking', color: t.danger, onTap: () async {
              if (!await confirm(context, title: 'Cancel this booking?', body: '${stay.str('title')}. The host will be told, and the dates open up for others.', action: 'Cancel booking')) return;
              try {
                await ref.read(apiProvider).patch('/market/bookings/${booking.id}/cancel');
                ref.invalidate(bookingsProvider);
                if (context.mounted) toast(context, 'Booking cancelled.');
              } catch (error) {
                if (context.mounted) toast(context, errorText(error));
              }
            }),
          ),
      ]),
    );
  }
}
