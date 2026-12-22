import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'bookings_screen.dart';
import 'listing.dart';
import 'search_sheet.dart';

Future<void> openBooking(BuildContext context, WidgetRef ref, Listing stay) async {
  final sent = await showSheet<bool>(context, title: 'Request to book', builder: (_) => _Booking(stay, ref.read(searchProvider(Kind.stay))));
  if (sent != true || !context.mounted) return;
  ref.invalidate(bookingsProvider);
  ref.invalidate(listingProvider((Kind.stay, stay.id)));
  toast(context, 'Request sent to ${stay.hostName}.');
  context.push('/bookings');
}

class _Booking extends ConsumerStatefulWidget {
  const _Booking(this.stay, this.search);
  final Listing stay;
  final Search search;
  @override
  ConsumerState<_Booking> createState() => _BookingState();
}

class _BookingState extends ConsumerState<_Booking> {
  late final int _most = widget.stay.json.number('maxGuests', 1).toInt();
  late DateTimeRange? _dates = widget.search.checkIn == null ? null : DateTimeRange(start: widget.search.checkIn!, end: widget.search.checkOut!);
  late int _guests = widget.search.guests.clamp(1, _most);
  final _note = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  // Counted in UTC so a clock change never adds or drops a night.
  int get _nights => _dates == null ? 0 : DateTime.utc(_dates!.end.year, _dates!.end.month, _dates!.end.day).difference(DateTime.utc(_dates!.start.year, _dates!.start.month, _dates!.start.day)).inDays;

  Future<void> _pick() async {
    final picked = await pickDates(context, initial: _dates);
    if (picked == null) return;
    setState(() {
      _dates = picked;
      _error = null;
    });
  }

  Future<void> _send() async {
    if (_nights < 1) return setState(() => _error = 'Choose your check-in and check-out dates.');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(apiProvider).post('/market/stays/${widget.stay.id}/bookings', {'checkIn': isoDay(_dates!.start), 'checkOut': isoDay(_dates!.end), 'guests': _guests, 'note': _note.text.trim()});
      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = errorText(error);
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tone, nightly = widget.stay.json.number('pricePerNight');
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(widget.stay.title, style: Type.body.copyWith(color: t.body)),
      const SizedBox(height: 16),
      Btn(_dates == null ? 'Choose dates' : dateSpan(_dates!.start, _dates!.end), kind: BtnKind.outline, icon: Ic.calendar, onTap: _pick),
      const SizedBox(height: 18),
      Stepper2(label: 'Guests, up to $_most', value: _guests, min: 1, max: _most, onChanged: (value) => setState(() => _guests = value)),
      const SizedBox(height: 18),
      Field('Message to the host', optional: true, controller: _note, lines: 2, maxLength: 500, hint: 'When you’ll arrive, or anything they should know', capitals: TextCapitalization.sentences),
      if (_nights > 0) ...[
        const Rule(),
        Fact('${peso(nightly)} for ${plural(_nights, 'night')}', peso(nightly * _nights), strong: true),
      ],
      if (_error != null) ...[const SizedBox(height: 14), Notice(_error!)],
      const SizedBox(height: 18),
      Btn('Send request', busy: _busy, onTap: _send),
      const SizedBox(height: 10),
      Text('${widget.stay.hostName} has to accept first. Agree on payment with them directly.', style: Type.small.copyWith(color: t.muted)),
    ]);
  }
}
