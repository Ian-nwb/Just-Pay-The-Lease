import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'work.dart';

Future<void> openRenewal(BuildContext context, WidgetRef ref, Json lease, Json request) async {
  final done = await showSheet<String>(context, title: '${lease.obj('tenant').str('name')} wants to renew', builder: (_) => _Renewal(lease, request));
  if (done == null) return;
  ref.invalidate(renewalsProvider);
  if (context.mounted) toast(context, done);
}

class _Renewal extends ConsumerStatefulWidget {
  const _Renewal(this.lease, this.request);
  final Json lease, request;
  @override
  ConsumerState<_Renewal> createState() => _RenewalState();
}

class _RenewalState extends ConsumerState<_Renewal> {
  final _note = TextEditingController();
  String? _busy, _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _answer(String action) async {
    setState(() {
      _busy = action;
      _error = null;
    });
    try {
      await ref.read(apiProvider).patch('/landlord/lease-extensions/${widget.lease.str('leaseId')}/${widget.request.id}', {'action': action, 'landlordNotes': _note.text.trim()});
      if (mounted) Navigator.pop(context, action == 'approve' ? 'Lease renewed.' : 'Request turned down.');
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = errorText(error);
          _busy = null;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.request;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('${widget.lease.obj('unit').str('label')}, ${widget.lease.obj('property').str('name')}', style: Type.body.copyWith(color: context.tone.body)),
      const SizedBox(height: 10),
      Fact('For', plural(r.number('termMonths'), 'more month')),
      if (r.date('proposedEndDate') != null) Fact('New end date', fullDate(r.date('proposedEndDate'))),
      Fact('Rent', '${peso(widget.lease.number('monthlyRent'))} a month'),
      if (r.str('notes').isNotEmpty) ...[const SizedBox(height: 10), Notice(r.str('notes'), mood: Mood.plain)],
      const SizedBox(height: 16),
      Field('Note to them', optional: true, controller: _note, lines: 2, maxLength: 1000, capitals: TextCapitalization.sentences),
      if (_error != null) ...[const SizedBox(height: 14), Notice(_error!)],
      const SizedBox(height: 18),
      Btn('Renew the lease', busy: _busy == 'approve', onTap: _busy == null ? () => _answer('approve') : null),
      const SizedBox(height: 10),
      Btn('Turn down', kind: BtnKind.danger, busy: _busy == 'reject', onTap: _busy == null ? () => _answer('reject') : null),
    ]);
  }
}
