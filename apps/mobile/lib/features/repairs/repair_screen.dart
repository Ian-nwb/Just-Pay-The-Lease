import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../home/resident.dart';
import 'tickets.dart';

class RepairScreen extends ConsumerWidget {
  const RepairScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tickets = ref.watch(ticketsProvider);
    if (!tickets.hasValue) return Scaffold(appBar: const PageHead('Repair'), body: Loaded(tickets, retry: () => ref.invalidate(ticketsProvider), builder: (_) => const SizedBox()));
    final ticket = tickets.requireValue.where((t) => t.id == id).firstOrNull;
    if (ticket == null) return SubPage(title: 'Repair', onRefresh: () => ref.refresh(ticketsProvider.future), children: const [EmptyNote(title: 'Not found', body: 'This repair isn’t on your account anymore.')]);

    final t = context.tone, body = Type.body.copyWith(color: t.body), j = ticket.json;
    final phone = ticket.technician.str('phone'), canEnter = j.str('entryPreference') == 'ok_if_not_home';
    Future<void> act(Future<void> Function(Api api) run, String done) async {
      try {
        await run(ref.read(apiProvider));
        ref.invalidate(ticketsProvider);
        ref.invalidate(dashProvider);
        if (context.mounted) toast(context, done);
      } catch (error) {
        if (context.mounted) toast(context, errorText(error));
      }
    }

    return SubPage(
      title: 'Repair',
      onRefresh: () => ref.refresh(ticketsProvider.future),
      footer: Btn('Add a note', kind: BtnKind.outline, onTap: () async {
        final note = await showSheet<String>(context, title: 'Add a note', builder: (_) => const NoteForm(hint: 'Anything that helps get it fixed', button: 'Add note'));
        if (note != null) await act((api) => api.post('/tenant/tickets/$id/comments', {'note': note}), 'Note added.');
      }),
      children: [
        Semantics(header: true, child: Text(ticket.title, style: Type.display.copyWith(fontSize: 27, height: 1.2, color: t.ink))),
        const SizedBox(height: 14),
        if (ticket.step > 0) ...[RepairSteps(ticket.step), const SizedBox(height: 10)],
        Row(children: [
          Expanded(child: Text(ticket.sentence, style: body)),
          const SizedBox(width: 12),
          Tag(ticket.statusLabel, mood: ticket.mood),
        ]),
        if (ticket.technicianName.isNotEmpty) ...[
          const Rule(),
          Row(children: [
            Avatar(ticket.technicianName),
            const SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(ticket.technicianName, style: Type.strong.copyWith(color: t.ink)),
                Text(ticket.technician.str('company', 'Technician'), style: Type.small.copyWith(color: t.body)),
              ]),
            ),
            if (phone.isNotEmpty) IconBtn(Ic.phone, label: 'Call ${ticket.technicianName}', background: t.soft, color: t.link, size: 21, onTap: () => launchUrl(Uri(scheme: 'tel', path: phone))),
          ]),
        ],
        const Rule(),
        Text(j.str('description'), style: body),
        if (j.strings('photoUrls').isNotEmpty) ...[
          const SizedBox(height: 14),
          SizedBox(
            height: 150,
            child: ListView(scrollDirection: Axis.horizontal, children: [
              for (final url in j.strings('photoUrls')) Padding(padding: const EdgeInsets.only(right: 10), child: Photo(url, width: 150, height: 150, radius: 14, label: 'Photo of the problem')),
            ]),
          ),
        ],
        if (ticket.open) ...[
          const Rule(),
          CheckRow(
            title: 'Okay to enter if I’m out', value: canEnter,
            subtitle: j.str('entryPreference') == 'custom' ? j.str('entryNote') : canEnter ? 'The technician can go in without you' : 'You’ll need to be home',
            onChanged: (value) => act((api) => api.patch('/tenant/tickets/$id/access', {'entryPreference': value ? 'ok_if_not_home' : 'must_be_present'}), value ? 'They can go in when you’re out.' : 'They’ll only come when you’re home.'),
          ),
        ],
        const SectionTitle('What’s happened so far'),
        for (final event in j.list('statusHistory').reversed) _Event(event.str('note'), Ticket.labelOf(event.str('status')), event.str('changedByName', event.str('changedBy')), event.date('timestamp')),
        if (const ['submitted', 'acknowledged'].contains(ticket.status))
          LinkBtn('Cancel this repair', color: t.danger, onTap: () async {
            if (await confirm(context, title: 'Cancel this repair?', body: 'Your landlord will be told it’s no longer needed.', action: 'Cancel repair')) await act((api) => api.patch('/tenant/tickets/$id/cancel', {'reason': 'Cancelled by resident'}), 'Repair cancelled.');
          }),
      ],
    );
  }
}

class _Event extends StatelessWidget {
  const _Event(this.note, this.label, this.who, this.when);
  final String note, label, who;
  final DateTime? when;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Container(width: 9, height: 9, margin: const EdgeInsets.only(top: 7, right: 14), decoration: BoxDecoration(color: t.link, shape: BoxShape.circle)),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(note.isEmpty || note == 'Maintenance ticket submitted by tenant' ? label : note, style: Type.body.copyWith(color: t.ink)),
            Text([if (who.isNotEmpty) who, shortWhen(when)].join(', '), style: Type.small.copyWith(color: t.muted)),
          ]),
        ),
      ]),
    );
  }
}

/// A sheet with one text box. Returns what was written.
class NoteForm extends StatefulWidget {
  const NoteForm({super.key, required this.hint, required this.button, this.label = 'Note', this.start = ''});
  final String hint, button, label, start;
  @override
  State<NoteForm> createState() => _NoteFormState();
}

class _NoteFormState extends State<NoteForm> {
  late final _text = TextEditingController(text: widget.start);
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(children: [
    Field(widget.label, controller: _text, lines: 4, maxLength: 1000, hint: widget.hint, error: _error, autofocus: true, capitals: TextCapitalization.sentences),
    const SizedBox(height: 18),
    Btn(widget.button, onTap: () => _text.text.trim().isEmpty ? setState(() => _error = 'Write something first.') : Navigator.pop(context, _text.text.trim())),
  ]);
}
