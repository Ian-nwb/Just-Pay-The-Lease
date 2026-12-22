import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/json.dart';
import '../../core/widgets.dart';
import 'listing.dart';
import 'save_button.dart';

class SavedScreen extends ConsumerWidget {
  const SavedScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: const PageHead('Saved'),
    body: Loaded(ref.watch(savedProvider), retry: () => ref.invalidate(savedProvider), builder: (items) => RefreshIndicator(
      onRefresh: () => ref.refresh(savedProvider.future),
      child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.fromLTRB(22, 6, 22, 24 + MediaQuery.paddingOf(context).bottom), children: [
        if (items.isEmpty) EmptyNote(title: 'Nothing saved yet', body: 'Tap the bookmark on any place to keep it here.', button: 'Look around', onTap: () => context.go('/explore')),
        for (final item in items)
          RowItem(
            title: item.str('title', 'Listing'),
            subtitle: [
              switch (Kind.of(item.str('targetType'))) { Kind.stay => 'Short stay', Kind.home => 'Home for rent', Kind.parking => 'Parking', Kind.land => 'Land', Kind.post => 'Post' },
              if (item.str('authorName').isNotEmpty) 'by ${item.str('authorName')}',
            ].join(' '),
            trailing: SaveButton(Listing(Kind.of(item.str('targetType')), Json({'_id': item.str('targetId'), 'title': item.str('title')})), plain: true),
            onTap: () => context.push('/listing/${item.str('targetType')}/${item.str('targetId')}'),
          ),
      ]),
    )),
  );
}
