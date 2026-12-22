import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'papers.dart';

Future<void> openRenew(BuildContext context, WidgetRef ref) => _open(context, ref, 'Ask to renew', const _Renew());
Future<void> openMoveOut(BuildContext context, WidgetRef ref, DateTime? leaseEnd) => _open(context, ref, 'Ask to move out early', _MoveOut(leaseEnd));

Future<void> _open(BuildContext context, WidgetRef ref, String title, Widget form) async {
  if (await showSheet<bool>(context, title: title, builder: (_) => form) != true) return;
  ref.invalidate(leaseProvider);
  if (context.mounted) toast(context, 'Sent to your landlord.');
}

/// Shared sending, waiting and failing for the two requests.
mixin _Sends<T extends ConsumerStatefulWidget> on ConsumerState<T> {
  bool busy = false;
  String? error;

  Future<void> send(String path, Map<String, Object?> body) async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await ref.read(apiProvider).post(path, body);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          error = errorText(e);
          busy = false;
        });
      }
    }
  }
}

class _Renew extends ConsumerStatefulWidget {
  const _Renew();
  @override
  ConsumerState<_Renew> createState() => _RenewState();
}

class _RenewState extends ConsumerState<_Renew> with _Sends {
  final _notes = TextEditingController();
  int _months = 12;

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Text('How long do you want to stay?', style: Type.body.copyWith(color: context.tone.body)),
    const SizedBox(height: 12),
    Chips(options: const {6: '6 months', 12: '1 year', 24: '2 years'}, selected: _months, onSelect: (value) => setState(() => _months = value)),
    const SizedBox(height: 18),
    Field('Note', optional: true, controller: _notes, lines: 3, maxLength: 2000, capitals: TextCapitalization.sentences),
    if (error != null) ...[const SizedBox(height: 14), Notice(error!)],
    const SizedBox(height: 18),
    Btn('Send request', busy: busy, onTap: () => send('/tenant/lease/extension', {'termMonths': _months, 'notes': _notes.text.trim()})),
  ]);
}

class _MoveOut extends ConsumerStatefulWidget {
  const _MoveOut(this.leaseEnd);
  final DateTime? leaseEnd;
  @override
  ConsumerState<_MoveOut> createState() => _MoveOutState();
}

class _MoveOutState extends ConsumerState<_MoveOut> with _Sends {
  final _reason = TextEditingController();
  DateTime? _day;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _pick() async {
    final now = DateTime.now(), first = DateTime(now.year, now.month, now.day + 1);
    final end = widget.leaseEnd == null ? null : calendarDay(widget.leaseEnd!);
    final last = end == null ? DateTime(now.year + 2) : DateTime(end.year, end.month, end.day - 1);
    if (last.isBefore(first)) return setState(() => error = 'Your lease ends before you could move out early.');
    final day = await showDatePicker(context: context, firstDate: first, lastDate: last, initialDate: _day ?? first, helpText: 'Move-out date');
    if (day != null) setState(() => _day = day);
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Text('Your landlord decides. Check your lease for notice periods and fees first.', style: Type.body.copyWith(color: context.tone.body)),
    const SizedBox(height: 16),
    Btn(_day == null ? 'Choose a move-out date' : MaterialLocalizations.of(context).formatFullDate(_day!), kind: BtnKind.outline, icon: Ic.calendar, onTap: _pick),
    const SizedBox(height: 18),
    Field('Reason', controller: _reason, lines: 3, maxLength: 2000, capitals: TextCapitalization.sentences),
    if (error != null) ...[const SizedBox(height: 14), Notice(error!)],
    const SizedBox(height: 18),
    Btn('Send request', busy: busy, onTap: () {
      if (_day == null || _reason.text.trim().isEmpty) return setState(() => error = 'Choose a date and give a reason.');
      send('/tenant/lease/end-early', {'requestedMoveOutDate': isoDay(_day!), 'reason': _reason.text.trim()});
    }),
  ]);
}
