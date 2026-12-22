import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'work.dart';

enum _View { check('To check'), owed('Owed'), paid('Paid'); const _View(this.label); final String label; }

class RentRollScreen extends ConsumerStatefulWidget {
  const RentRollScreen({super.key});
  @override
  ConsumerState<RentRollScreen> createState() => _RentRollScreenState();
}

class _RentRollScreenState extends ConsumerState<RentRollScreen> {
  _View? _view;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: const PageHead('Rent'),
    body: Loaded(ref.watch(duesProvider), retry: () => ref.invalidate(duesProvider), builder: (all) {
      final check = all.where((d) => d.toCheck).toList(), view = _view ?? (check.isEmpty ? _View.owed : _View.check);
      final never = DateTime(1970);
      final items = switch (view) {
        _View.check => check,
        _View.owed => all.where((d) => d.open && !d.toCheck).toList()..sort((a, b) => (a.due ?? never).compareTo(b.due ?? never)),
        _View.paid => all.where((d) => d.paid).toList()..sort((a, b) => (b.due ?? never).compareTo(a.due ?? never)),
      };
      return Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(22, 4, 22, 8),
          child: Align(alignment: Alignment.centerLeft, child: Chips(options: {for (final v in _View.values) v: v == _View.check && check.isNotEmpty ? '${v.label} (${check.length})' : v.label}, selected: view, onSelect: (v) => setState(() => _view = v))),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () => ref.refresh(duesProvider.future),
            child: ListView.builder(
              physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.fromLTRB(22, 0, 22, 24 + MediaQuery.paddingOf(context).bottom),
              itemCount: items.isEmpty ? 1 : items.length,
              itemBuilder: (context, index) {
                if (items.isEmpty) return EmptyNote(title: switch (view) { _View.check => 'Nothing to check', _View.owed => 'Nobody owes you', _View.paid => 'No payments yet' }, body: switch (view) { _View.check => 'Receipts and cash payments from residents show up here.', _View.owed => 'Every bill so far is paid.', _View.paid => 'Paid bills are kept here.' }, top: 32);
                final d = items[index];
                return RowItem(
                  title: d.who, subtitle: '${d.unit}, ${d.period.isEmpty ? dayMonth(d.due) : d.period}',
                  trailing: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(peso(view == _View.check ? d.sent : view == _View.owed ? d.left : d.amount), style: Type.strong.copyWith(color: context.tone.ink)),
                    const SizedBox(height: 3),
                    if (d.toCheck) Tag(d.cash ? 'Cash' : 'Receipt', mood: Mood.wait) else if (d.late) Tag('${plural(d.daysLate, 'day')} late', mood: Mood.bad) else if (d.paid) const Tag('Paid', mood: Mood.good) else Tag('Due ${dayMonth(d.due)}'),
                  ]),
                  onTap: () => context.push('/work/rent/${d.id}'),
                );
              },
            ),
          ),
        ),
      ]);
    }),
  );
}
