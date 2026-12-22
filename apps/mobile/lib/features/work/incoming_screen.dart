import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../explore/bookings_screen.dart';
import '../explore/search_sheet.dart';
import 'work.dart';

/// Booking requests for the host's short stays.
class IncomingScreen extends ConsumerWidget {
  const IncomingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: const PageHead('Stay bookings'),
    body: Loaded(ref.watch(incomingBookingsProvider), retry: () => ref.invalidate(incomingBookingsProvider), builder: (all) {
      final items = [...all.where((b) => b.str('status') == 'pending'), ...all.where((b) => b.str('status') != 'pending')];
      return RefreshIndicator(
        onRefresh: () => ref.refresh(incomingBookingsProvider.future),
        child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.fromLTRB(22, 6, 22, 24 + MediaQuery.paddingOf(context).bottom), children: [
          if (items.isEmpty) const EmptyNote(title: 'No bookings yet', body: 'When someone asks to book one of your stays, answer them here.'),
          for (final item in items) _Request(item),
        ]),
      );
    }),
  );
}

class _Request extends ConsumerStatefulWidget {
  const _Request(this.booking);
  final Json booking;
  @override
  ConsumerState<_Request> createState() => _RequestState();
}

class _RequestState extends ConsumerState<_Request> {
  String? _busy;

  Future<void> _answer(String status) async {
    final guest = widget.booking.obj('tenant').str('name');
    if (status == 'declined' && !await confirm(context, title: 'Turn $guest down?', body: 'They’ll be told these dates don’t work.', action: 'Turn down')) return;
    setState(() => _busy = status);
    try {
      await ref.read(apiProvider).patch('/market/bookings/${widget.booking.id}', {'status': status});
      ref.invalidate(incomingBookingsProvider);
      if (mounted) toast(context, status == 'approved' ? 'Booked. $guest has been told.' : '$guest has been told.');
    } catch (error) {
      if (mounted) toast(context, errorText(error));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tone, b = widget.booking, from = b.date('checkIn'), to = b.date('checkOut');
    final (label, mood) = b.str('status') == 'pending' ? ('Answer this', Mood.wait) : bookingStatus(b.str('status'));
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 18),
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: t.line))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Avatar(b.obj('tenant').str('name')),
          const SizedBox(width: 14),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(b.obj('tenant').str('name'), style: Type.strong.copyWith(color: t.ink)),
            Text(b.obj('stay').str('title'), style: Type.small.copyWith(color: t.body)),
          ])),
          const SizedBox(width: 10),
          Tag(label, mood: mood),
        ]),
        const SizedBox(height: 10),
        if (from != null && to != null) Fact('${dateSpan(from, to)}, ${plural(b.number('guests', 1), 'guest')}', peso(b.number('totalPrice')), strong: true),
        if (b.str('note').isNotEmpty) Text('“${b.str('note')}”', style: Type.body.copyWith(color: t.body)),
        if (b.str('status') == 'pending') ...[
          const SizedBox(height: 14),
          Row(children: [
            Expanded(child: Btn('Turn down', kind: BtnKind.outline, busy: _busy == 'declined', onTap: _busy == null ? () => _answer('declined') : null)),
            const SizedBox(width: 10),
            Expanded(child: Btn('Accept', busy: _busy == 'approved', onTap: _busy == null ? () => _answer('approved') : null)),
          ]),
        ],
      ]),
    );
  }
}
