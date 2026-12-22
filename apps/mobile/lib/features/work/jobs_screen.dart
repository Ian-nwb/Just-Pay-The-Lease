import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../account/notifications_screen.dart';
import 'work.dart';
import 'work_home.dart';

/// Repairs to do. This is the technician's home, and a page of its own for landlords and managers.
class JobsScreen extends ConsumerWidget {
  const JobsScreen({super.key, this.home = false});
  final bool home;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final jobs = ref.watch(jobsProvider), t = context.tone;
    final list = Loaded(jobs, retry: () => ref.invalidate(jobsProvider), builder: (all) {
      final open = all.where((j) => j.open).toList()..sort((a, b) {
        if (a.urgent != b.urgent) return a.urgent ? -1 : 1;
        return a.step.compareTo(b.step);
      });
      final done = all.where((j) => !j.open).toList();
      Widget row(Job j) => RowItem(
        title: j.title, subtitle: '${j.unit}, ${j.building}${j.open ? '\n${j.sentence}' : ''}',
        trailing: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Tag(j.statusLabel, mood: j.mood),
          if (j.open && j.urgent) ...[const SizedBox(height: 5), Tag(j.json.str('priority') == 'emergency' ? 'Emergency' : 'Urgent', mood: Mood.bad)],
        ]),
        onTap: () => context.push('/work/repairs/${j.id}'),
      );
      return RefreshIndicator(
        onRefresh: () {
          ref.invalidate(notificationsProvider);
          return ref.refresh(jobsProvider.future);
        },
        child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.fromLTRB(22, home ? 12 : 6, 22, 24 + (home ? 0 : MediaQuery.paddingOf(context).bottom)), children: [
          if (home) ...[
            TabTitle(open.isEmpty ? 'No repairs waiting' : open.length == 1 ? '1 repair to do' : '${open.length} repairs to do', action: const BellButton()),
            const SizedBox(height: 10),
            Text('Hi ${ref.watch(sessionProvider).user?.firstName ?? ''}. ${open.isEmpty ? 'New jobs show up here.' : 'Urgent ones are first.'}', style: Type.body.copyWith(color: t.body)),
            const SizedBox(height: 8),
          ] else if (all.isEmpty) const EmptyNote(title: 'No repairs', body: 'When a resident reports something, it shows up here.'),
          for (final job in open) row(job),
          if (done.isNotEmpty) ...[const SectionTitle('Finished', bottom: 2), for (final job in done) row(job)],
        ]),
      );
    });
    if (home) return AnnotatedRegion(value: barsFor(context), child: Scaffold(body: SafeArea(bottom: false, child: list)));
    return Scaffold(appBar: const PageHead('Repairs'), body: list);
  }
}

