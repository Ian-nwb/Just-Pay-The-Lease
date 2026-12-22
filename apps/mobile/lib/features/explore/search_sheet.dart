import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'listing.dart';

String dateSpan(DateTime from, DateTime to) => from.month == to.month ? '${DateFormat('MMM d').format(from)} to ${to.day}' : '${DateFormat('MMM d').format(from)} to ${DateFormat('MMM d').format(to)}';

/// The second line of the search box: "Jan 4 to 7, 3 guests", or what can be narrowed down.
String describeSearch(Kind kind, Search s) {
  final price = s.maxPrice > 0 ? 'up to ${peso(s.maxPrice)}' : '';
  final parts = switch (kind) {
    Kind.stay => [
      if (s.checkIn == null && s.guests == 0 && s.type.isEmpty && s.maxPrice == 0) 'Any dates, any guests' else ...[
        s.checkIn == null ? 'Any dates' : dateSpan(s.checkIn!, s.checkOut!),
        s.guests == 0 ? '' : plural(s.guests, 'guest'), stayTypes[s.type] ?? '', price,
      ],
    ],
    Kind.home => [homeTypes[s.type] ?? 'Any home', s.bedrooms == 0 ? '' : '${plural(s.bedrooms, 'bedroom')} or more', s.maxPrice == 0 ? 'any rent' : price],
    Kind.parking => [s.type.isEmpty ? 'Any vehicle' : vehicles[s.type]!, price],
    Kind.land => [s.type.isEmpty ? 'Any use' : zonings[s.type]!],
    Kind.post => ['Search posts by place or words'],
  };
  return parts.where((p) => p.isNotEmpty).join(', ');
}

Future<void> openSearch(BuildContext context, WidgetRef ref, Kind kind) async {
  final next = await showSheet<Search>(context, title: kind == Kind.post ? 'Search the feed' : 'Find ${kind.tab.toLowerCase()}', builder: (_) => _Form(kind, ref.read(searchProvider(kind))));
  if (next != null) ref.read(searchProvider(kind).notifier).set(next);
}

/// Dates for a stay, in the app's colours.
Future<DateTimeRange?> pickDates(BuildContext context, {DateTimeRange? initial}) {
  final now = DateTime.now(), today = DateTime(now.year, now.month, now.day);
  return showDateRangePicker(
    context: context, firstDate: today, lastDate: today.add(const Duration(days: 365)), initialDateRange: initial,
    helpText: 'Check-in and check-out', saveText: 'Use dates',
  );
}

class _Form extends StatefulWidget {
  const _Form(this.kind, this.start);
  final Kind kind;
  final Search start;
  @override
  State<_Form> createState() => _FormState();
}

class _FormState extends State<_Form> {
  late final _where = TextEditingController(text: widget.start.where);
  late final _price = TextEditingController(text: widget.start.maxPrice == 0 ? '' : '${widget.start.maxPrice}');
  late DateTimeRange? _dates = widget.start.checkIn == null ? null : DateTimeRange(start: widget.start.checkIn!, end: widget.start.checkOut!);
  late int _guests = widget.start.guests, _bedrooms = widget.start.bedrooms;
  late String _type = widget.start.type;

  @override
  void dispose() {
    _where.dispose();
    _price.dispose();
    super.dispose();
  }

  void _apply() => Navigator.pop(context, Search(
    where: _where.text.trim(), checkIn: _dates?.start, checkOut: _dates?.end, guests: _guests, bedrooms: _bedrooms, type: _type,
    maxPrice: int.tryParse(_price.text.replaceAll(RegExp(r'\D'), '')) ?? 0,
  ));

  @override
  Widget build(BuildContext context) {
    final t = context.tone, kind = widget.kind;
    final types = switch (kind) { Kind.stay => stayTypes, Kind.home => homeTypes, Kind.parking => vehicles, Kind.land => zonings, Kind.post => const <String, String>{} };
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Field(kind == Kind.post ? 'Place or words' : 'Where', controller: _where, hint: kind == Kind.post ? 'Makati, studio, parking' : 'City or neighborhood', action: TextInputAction.search, onSubmitted: (_) => _apply(), capitals: TextCapitalization.words),
      if (kind == Kind.stay) ...[
        const SizedBox(height: 18),
        Text('Dates', style: Type.small.copyWith(color: t.ink, fontWeight: FontWeight.w500)),
        const SizedBox(height: 7),
        Btn(_dates == null ? 'Any dates' : dateSpan(_dates!.start, _dates!.end), kind: BtnKind.outline, icon: Ic.calendar, onTap: () async {
          final picked = await pickDates(context, initial: _dates);
          if (picked != null && picked.duration.inDays > 0) setState(() => _dates = picked);
        }),
        if (_dates != null) LinkBtn('Clear dates', onTap: () => setState(() => _dates = null)),
        const SizedBox(height: 18),
        Stepper2(label: 'Guests', value: _guests, min: 0, max: 20, onChanged: (value) => setState(() => _guests = value)),
      ],
      if (kind == Kind.home) ...[const SizedBox(height: 18), Stepper2(label: 'Bedrooms, at least', value: _bedrooms, min: 0, max: 8, onChanged: (value) => setState(() => _bedrooms = value))],
      if (types.isNotEmpty) ...[
        const SizedBox(height: 18),
        Text(switch (kind) { Kind.parking => 'Vehicle', Kind.land => 'Use', _ => 'Kind of place' }, style: Type.small.copyWith(color: t.ink, fontWeight: FontWeight.w500)),
        const SizedBox(height: 9),
        Chips(options: {'': 'Any', ...types}, selected: _type, onSelect: (value) => setState(() => _type = value)),
      ],
      if (kind != Kind.land && kind != Kind.post) ...[
        const SizedBox(height: 18),
        Field(kind == Kind.stay ? 'Highest price a night' : 'Highest price a month', controller: _price, optional: true, keyboard: TextInputType.number, hint: '₱', formatters: [FilteringTextInputFormatter.digitsOnly], maxLength: 8),
      ],
      const SizedBox(height: 24),
      Btn('Search', onTap: _apply),
      if (!widget.start.isEmpty) Center(child: LinkBtn('Clear search', onTap: () => Navigator.pop(context, const Search()))),
    ]);
  }
}
