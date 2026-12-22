import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../repairs/repair_screen.dart';
import '../repairs/tickets.dart';
import 'contact_row.dart';
import 'work.dart';

/// One repair, with the next thing to do as the main button.
class JobScreen extends ConsumerStatefulWidget {
  const JobScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<JobScreen> createState() => _JobScreenState();
}

class _JobScreenState extends ConsumerState<JobScreen> {
  bool _busy = false;

  Future<void> _act(String path, Map<String, Object?> body, String done) async {
    setState(() => _busy = true);
    try {
      await ref.read(apiProvider).patch('/landlord/tickets/${widget.id}/$path', body);
      ref.invalidate(jobsProvider);
      if (mounted) toast(context, done);
    } catch (error) {
      if (mounted) toast(context, errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _finish(Job job) async {
    final note = await showSheet<String>(context, title: 'Mark as fixed', builder: (_) => const NoteForm(label: 'What did you do?', hint: 'Cleaned the filter and refilled the refrigerant', button: 'Mark as fixed'));
    if (note != null) await _act('status', {'status': 'resolved', 'note': note}, 'Marked as fixed. ${job.who.split(' ').first} will be told.');
  }

  Future<void> _assign(Job job) async {
    final picked = await showSheet<(String, String)>(context, title: 'Who will fix it?', builder: (_) => _Assign(job));
    if (picked != null) await _act('assign', {'staffId': picked.$1, 'eta': picked.$2}, 'Assigned. The resident has been told.');
  }

  @override
  Widget build(BuildContext context) {
    final jobs = ref.watch(jobsProvider);
    if (!jobs.hasValue) return Scaffold(appBar: const PageHead('Repair'), body: Loaded(jobs, retry: () => ref.invalidate(jobsProvider), builder: (_) => const SizedBox()));
    final job = jobs.requireValue.where((j) => j.id == widget.id).firstOrNull;
    if (job == null) return const SubPage(title: 'Repair', children: [EmptyNote(title: 'Not found', body: 'This repair was removed, or it isn’t yours anymore.')]);

    final t = context.tone, j = job.json, body = Type.body.copyWith(color: t.body);
    final technician = ref.watch(sessionProvider.select((s) => s.user?.role)) == Role.technician;
    final assigned = job.technicianName.isNotEmpty;
    final main = !job.open ? null
        : technician ? (job.status == 'in_progress' ? Btn('Mark as fixed', busy: _busy, onTap: () => _finish(job)) : Btn('Start this job', busy: _busy, onTap: () => _act('status', {'status': 'in_progress', 'note': 'Started the job'}, 'Started.')))
        : assigned ? Btn('Mark as fixed', busy: _busy, onTap: () => _finish(job))
        : Btn('Send someone', busy: _busy, onTap: () => _assign(job));
    return SubPage(
      title: 'Repair',
      onRefresh: () => ref.refresh(jobsProvider.future),
      footer: main,
      children: [
        Semantics(header: true, child: Text(job.title, style: Type.display.copyWith(fontSize: 27, height: 1.2, color: t.ink))),
        const SizedBox(height: 14),
        if (job.step > 0) ...[RepairSteps(job.step), const SizedBox(height: 10)],
        Row(children: [
          Expanded(child: Text(job.sentence, style: body)),
          if (job.open && job.urgent) ...[const SizedBox(width: 12), Tag(j.str('priority') == 'emergency' ? 'Emergency' : 'Urgent', mood: Mood.bad)],
        ]),
        const Rule(),
        ContactRow(name: job.who.isEmpty ? 'Resident' : job.who, note: '${job.unit}, ${job.building}', phone: job.phone, personId: j.obj('tenant').id, unitId: j.str('unitId')),
        const SizedBox(height: 14),
        Notice([
          switch (j.str('entryPreference')) { 'ok_if_not_home' => 'Okay to go in when they’re out.', 'custom' => j.str('entryNote'), _ => 'They need to be home.' },
          if (j.flag('petsPresent')) 'There are pets inside.',
        ].join(' '), mood: Mood.plain),
        const Rule(),
        Text(j.str('description'), style: body),
        if (j.strings('photoUrls').isNotEmpty) ...[
          const SizedBox(height: 14),
          SizedBox(
            height: 170,
            child: ListView(scrollDirection: Axis.horizontal, children: [
              for (final url in j.strings('photoUrls')) Padding(padding: const EdgeInsets.only(right: 10), child: Photo(url, width: 170, height: 170, radius: 14, label: 'Photo of the problem')),
            ]),
          ),
        ],
        if (j.str('propertyAddress').isNotEmpty) ...[const SizedBox(height: 14), Text(j.str('propertyAddress'), style: Type.small.copyWith(color: t.muted))],
        if (job.open) ...[
          const SizedBox(height: 8),
          Wrap(spacing: 22, children: [
            LinkBtn('Add a note', onTap: () async {
              final note = await showSheet<String>(context, title: 'Add a note', builder: (_) => const NoteForm(hint: 'The resident can read this', button: 'Add note'));
              if (note != null) await _act('status', {'status': job.status, 'note': note}, 'Note added.');
            }),
            if (!technician && assigned) LinkBtn('Send someone else', onTap: () => _assign(job)),
            if (!technician && job.status != 'in_progress') LinkBtn('Turn down', color: t.danger, onTap: () async {
              final note = await showSheet<String>(context, title: 'Turn this down?', builder: (_) => const NoteForm(label: 'Why?', hint: 'The resident will see this', button: 'Turn down'));
              if (note != null) await _act('status', {'status': 'rejected', 'note': note}, 'Turned down. The resident has been told.');
            }),
          ]),
        ],
        const SectionTitle('What’s happened so far'),
        for (final event in j.list('statusHistory').reversed)
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(event.str('note', Ticket.labelOf(event.str('status'))), style: Type.body.copyWith(color: t.ink)),
              Text([event.str('changedByName'), shortWhen(event.date('timestamp'))].where((s) => s.isNotEmpty).join(', '), style: Type.small.copyWith(color: t.muted)),
            ]),
          ),
      ],
    );
  }
}

final _techniciansProvider = FutureProvider.autoDispose<List<Json>>((ref) async => (await ref.watch(apiProvider).get('/landlord/staff/technicians')).list('data'));

/// Returns the person's id and when they'll come.
class _Assign extends ConsumerStatefulWidget {
  const _Assign(this.job);
  final Job job;
  @override
  ConsumerState<_Assign> createState() => _AssignState();
}

class _AssignState extends ConsumerState<_Assign> {
  final _eta = TextEditingController();
  String? _who, _error;

  @override
  void dispose() {
    _eta.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Loaded(ref.watch(_techniciansProvider), retry: () => ref.invalidate(_techniciansProvider), builder: (all) {
    final user = ref.read(sessionProvider).user!, building = widget.job.json.str('propertyId');
    // Only technicians who work in this building can be sent.
    final people = all.where((p) => p.list('propertyAssignments').any((b) => b.id == building)).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (final person in people) Padding(padding: const EdgeInsets.only(bottom: 10), child: ChoiceCard(title: '${person.str('firstName')} ${person.str('lastName')}'.trim(), subtitle: person.str('phone'), selected: _who == person.id, onTap: () => setState(() => _who = person.id))),
      if (user.role == Role.landlord) ChoiceCard(title: 'I’ll do it myself', selected: _who == user.id, onTap: () => setState(() => _who = user.id)),
      if (people.isEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text('No technicians work in this building yet. Add one on the JPTL website.', style: Type.small.copyWith(color: context.tone.body))),
      const SizedBox(height: 18),
      Field('When will they come?', optional: true, controller: _eta, hint: 'Today, 3:00 PM', maxLength: 80, capitals: TextCapitalization.sentences),
      if (_error != null) ...[const SizedBox(height: 14), Notice(_error!)],
      const SizedBox(height: 18),
      Btn('Send them', onTap: () => _who == null ? setState(() => _error = 'Choose who will fix it.') : Navigator.pop(context, (_who!, _eta.text.trim()))),
    ]);
  });
}
