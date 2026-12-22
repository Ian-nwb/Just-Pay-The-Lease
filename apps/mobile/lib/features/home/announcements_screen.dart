import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/format.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'resident.dart';

class AnnouncementsScreen extends ConsumerWidget {
  const AnnouncementsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: const PageHead('Building news'),
    body: Loaded(ref.watch(announcementsProvider), retry: () => ref.invalidate(announcementsProvider), builder: (items) => RefreshIndicator(
      onRefresh: () => ref.refresh(announcementsProvider.future),
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.fromLTRB(22, 10, 22, 24 + MediaQuery.paddingOf(context).bottom),
        itemCount: items.isEmpty ? 1 : items.length, separatorBuilder: (_, _) => const Rule(),
        itemBuilder: (context, index) {
          if (items.isEmpty) return const EmptyNote(title: 'No news', body: 'Notices from your building will show up here.');
          final item = items[index], t = context.tone;
          return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (item.flag('isPinned')) const Padding(padding: EdgeInsets.only(bottom: 8), child: Tag('Pinned')),
            Text(item.str('title'), style: Type.section.copyWith(color: t.ink)),
            const SizedBox(height: 4),
            Text(item.str('content', item.str('body')), style: Type.body.copyWith(color: t.body)),
            const SizedBox(height: 6),
            Text(shortWhen(item.date('createdAt')), style: Type.tiny.copyWith(fontSize: 14, color: t.muted)),
          ]);
        },
      ),
    )),
  );
}
