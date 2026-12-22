import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../auth/sign_in_screen.dart';
import 'ask_sheet.dart';
import 'booking_sheet.dart';
import 'explore_screen.dart';
import 'listing.dart';
import 'save_button.dart';

class DetailScreen extends ConsumerWidget {
  const DetailScreen({super.key, required this.kind, required this.id, this.preview});
  final String kind, id;

  /// What the list already knew, shown while the rest loads.
  final Json? preview;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final target = (Kind.of(kind), id), value = ref.watch(listingProvider(target));
    if (!value.hasValue && preview != null && !value.hasError) return _Detail(Listing(target.$1, preview!));
    if (!value.hasValue) return Scaffold(appBar: const PageHead(''), body: Loaded(value, retry: () => ref.invalidate(listingProvider(target)), builder: (_) => const SizedBox()));
    return _Detail(value.requireValue);
  }
}

class _Detail extends ConsumerWidget {
  const _Detail(this.listing);
  final Listing listing;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone, l = listing, bar = MediaQuery.paddingOf(context).top + 8;
    final path = '/listing/${l.kind.name}/${l.id}';
    void ask() => ref.read(sessionProvider).signedIn ? openAsk(context, ref, l) : askSignIn(context, returnTo: path);
    void book() => ref.read(sessionProvider).signedIn ? openBooking(context, ref, l) : askSignIn(context, returnTo: path);
    final role = ref.watch(sessionProvider.select((s) => s.user?.role));
    final canAct = !l.mine && (role == null || role == Role.resident || role == Role.landlord || role == Role.business);
    final canBook = canAct && l.kind == Kind.stay && role != Role.business;
    final body = Type.body.copyWith(color: t.body);

    return AnnotatedRegion(
      value: barsFor(context, onDark: true),
      child: Scaffold(
        body: Column(children: [
          Expanded(
            child: Stack(children: [
              ListView(padding: EdgeInsets.only(bottom: canAct ? 24 : 24 + MediaQuery.paddingOf(context).bottom), children: [
                _Gallery(l.photos, title: l.title),
                Padding(
                  padding: const EdgeInsets.fromLTRB(22, 22, 22, 0),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    if (postTypes[l.json.str('listingType')] case final type?) Padding(padding: const EdgeInsets.only(bottom: 8), child: Tag(type)),
                    Semantics(header: true, child: Text(l.title, style: Type.display.copyWith(fontSize: 27, height: 1.18, letterSpacing: -0.54, color: t.ink))),
                    const SizedBox(height: 6),
                    Text(l.summary, style: body),
                    if (_checks(l).isNotEmpty) ...[const Rule(), _CheckGrid(_checks(l))],
                    const Rule(),
                    if (l.description.isNotEmpty) ...[Text(l.description, style: body), const Rule()],
                    for (final (label, value) in _facts(l)) Fact(label, value),
                    if (_facts(l).isNotEmpty) const Rule(),
                    Row(children: [
                      Avatar(l.hostName),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(l.hostName, style: Type.strong.copyWith(color: t.ink)),
                          Text([
                            switch (l.kind) { Kind.stay => 'Your host', Kind.post => 'Posted ${shortWhen(l.json.date('createdAt'))}', _ => 'Listed by' },
                            if (l.host.flag('verified')) 'ID checked',
                          ].join(', '), style: Type.small.copyWith(color: t.body)),
                        ]),
                      ),
                      if (canBook) LinkBtn('Message', underline: true, onTap: ask),
                    ]),
                    if (l.kind == Kind.post) ...[const SizedBox(height: 14), VoteButtons(l, onVoted: () => ref.invalidate(listingProvider((Kind.post, l.id))))],
                    if (l.json.list('myBookings').isNotEmpty) ...[
                      const SizedBox(height: 18),
                      Notice('You already asked to book this place.', mood: Mood.plain),
                      LinkBtn('See your bookings', onTap: () => context.push('/bookings')),
                    ],
                  ]),
                ),
              ]),
              Positioned(left: 18, top: bar, child: IconBtn(Ic.back, label: 'Back', background: Colors.white, color: Tone.light.ink, onTap: () => context.canPop() ? context.pop() : context.go('/explore'))),
              if (!l.mine) Positioned(right: 18, top: bar, child: SaveButton(l)),
            ]),
          ),
          if (canAct)
            Container(
              decoration: BoxDecoration(color: t.surface, border: Border(top: BorderSide(color: t.line))),
              padding: const EdgeInsets.fromLTRB(22, 14, 22, 0),
              child: Padding(
                padding: EdgeInsets.only(bottom: bottomGap(context, 14)),
                child: Row(children: [
                  if (l.price.isNotEmpty) ...[
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                        Text(l.price, style: Type.title.copyWith(fontSize: 22, height: 1.2, color: t.ink)),
                        if (l.priceNote.isNotEmpty) Text(l.priceNote, style: Type.small.copyWith(color: t.body)),
                      ]),
                    ),
                    const SizedBox(width: 14),
                    Flexible(flex: 2, child: Align(alignment: Alignment.centerRight, child: Btn(canBook ? 'Request to book' : 'Message', expand: false, onTap: canBook ? book : ask))),
                  ] else
                    Expanded(child: Btn('Message ${l.host.str('name').split(' ').first}', onTap: ask)),
                ]),
              ),
            ),
        ]),
      ),
    );
  }

  static List<String> _checks(Listing l) => switch (l.kind) {
    Kind.stay => l.json.strings('amenities'),
    Kind.land => [
      for (final (key, name) in const [('power', 'Power'), ('water', 'Water'), ('drainage', 'Drainage'), ('internet', 'Internet')])
        if (l.json.obj('utilities').flag(key)) name,
    ],
    _ => const [],
  };

  static List<(String, String)> _facts(Listing l) {
    final j = l.json;
    return switch (l.kind) {
      Kind.stay => [
        if (j.str('checkInTime').isNotEmpty) ('Check in from', time24(j.str('checkInTime'))),
        if (j.str('checkOutTime').isNotEmpty) ('Check out by', time24(j.str('checkOutTime'))),
        if (j.str('houseRules').isNotEmpty) ('House rules', j.str('houseRules')),
      ],
      Kind.home => [
        ('Pets', j.flag('petsAllowed') ? 'Allowed' : 'Not allowed'),
        ('Parking', j.flag('hasParking') ? (j.number('parkingFee') > 0 ? '${peso(j.number('parkingFee'))} a month' : 'Included') : 'None'),
      ],
      Kind.parking => [
        if (j.str('label').isNotEmpty) ('Slot', j.str('label')),
        ('Fits', vehicles[j.str('vehicle')] ?? 'Car'),
      ],
      Kind.land => [
        if (j.number('askingRate') > 0) ('Price per sqm', '${peso(j.number('askingRate'))} a month'),
        if (j.number('roadFrontageM') > 0) ('Road frontage', '${j.number('roadFrontageM')} m'),
        if (j.str('address').isNotEmpty) ('Address', j.str('address')),
      ],
      Kind.post => [
        if (j.str('size').isNotEmpty) ('Size', j.str('size')),
        if (j.str('contactPerson').isNotEmpty) ('Contact', j.str('contactPerson')),
      ],
    };
  }
}

/// "15:00" as "3:00 PM".
String time24(String value) {
  final parts = value.split(':'), hour = int.tryParse(parts.first);
  if (hour == null || parts.length < 2) return value;
  return '${hour % 12 == 0 ? 12 : hour % 12}:${parts[1]} ${hour < 12 ? 'AM' : 'PM'}';
}

class _CheckGrid extends StatelessWidget {
  const _CheckGrid(this.items);
  final List<String> items;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) => Wrap(runSpacing: 12, children: [
      for (final item in items)
        SizedBox(
          width: box.maxWidth / 2,
          child: Row(children: [
            AppIcon(Ic.check, color: context.tone.link, size: 20, weight: 2.2),
            const SizedBox(width: 10),
            Expanded(child: Text(item, style: Type.body.copyWith(color: context.tone.ink))),
          ]),
        ),
    ]),
  );
}

class _Gallery extends StatefulWidget {
  const _Gallery(this.photos, {required this.title});
  final List<String> photos;
  final String title;
  @override
  State<_Gallery> createState() => _GalleryState();
}

class _GalleryState extends State<_Gallery> {
  int _at = 0;

  @override
  Widget build(BuildContext context) {
    final height = (MediaQuery.sizeOf(context).height * 0.44).clamp(240.0, 460.0), count = widget.photos.length;
    if (count < 2) return Photo(widget.photos.firstOrNull, height: height, radius: 0, label: 'Photo of ${widget.title}');
    return SizedBox(
      height: height,
      child: Stack(children: [
        PageView(onPageChanged: (page) => setState(() => _at = page), children: [
          for (final (index, url) in widget.photos.indexed) Photo(url, height: height, radius: 0, label: 'Photo ${index + 1} of $count, ${widget.title}'),
        ]),
        Positioned(
          right: 18, bottom: 16,
          child: ExcludeSemantics(
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.62), borderRadius: BorderRadius.circular(8)),
              child: Text('${_at + 1} of $count', style: Type.tiny.copyWith(color: Colors.white, fontWeight: FontWeight.w600)),
            ),
          ),
        ),
      ]),
    );
  }
}
