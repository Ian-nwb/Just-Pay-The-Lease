import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/widgets.dart';
import 'tickets.dart';

class RepairsScreen extends ConsumerWidget {
  const RepairsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: const PageHead('Repairs'),
    body: Loaded(ref.watch(ticketsProvider), retry: () => ref.invalidate(ticketsProvider), builder: (tickets) => Column(children: [
      Expanded(
        child: RefreshIndicator(
          onRefresh: () => ref.refresh(ticketsProvider.future),
          child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(22, 6, 22, 24), children: [
            if (tickets.isEmpty) const EmptyNote(title: 'No repairs', body: 'If something breaks, report it here and follow it until it’s fixed.'),
            for (final ticket in [...tickets.where((t) => t.open), ...tickets.where((t) => !t.open)])
              RowItem(title: ticket.title, subtitle: ticket.sentence, trailing: Tag(ticket.statusLabel, mood: ticket.mood), onTap: () => context.push('/repairs/${ticket.id}')),
          ]),
        ),
      ),
      FooterBar(Btn('Report a repair', onTap: () => context.push('/repairs/new'))),
    ])),
  );
}
