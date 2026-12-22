import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/files.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../repairs/repair_screen.dart';
import 'contact_row.dart';
import 'work.dart';

final _receiptProvider = FutureProvider.autoDispose.family<Uint8List, String>((ref, id) => ref.watch(apiProvider).bytes('/landlord/rentroll/$id/evidence'));

/// One bill. When a payment is waiting, the receipt is shown next to what it should say.
class BillScreen extends ConsumerStatefulWidget {
  const BillScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<BillScreen> createState() => _BillScreenState();
}

class _BillScreenState extends ConsumerState<BillScreen> {
  bool _busy = false;

  Future<void> _review(Due due, {String? reason}) async {
    setState(() => _busy = true);
    try {
      await ref.read(apiProvider).patch('/landlord/rentroll/${due.id}/review', reason == null ? {'action': 'approve'} : {'action': 'reject', 'reason': reason});
      HapticFeedback.mediumImpact();
      ref.invalidate(duesProvider);
      if (!mounted) return;
      toast(context, reason == null ? '${peso(due.sent)} from ${due.who} confirmed.' : '${due.who} has been told.');
      context.canPop() ? context.pop() : context.go('/home');
    } catch (error) {
      if (mounted) toast(context, errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final dues = ref.watch(duesProvider);
    if (!dues.hasValue) return Scaffold(appBar: const PageHead('Payment'), body: Loaded(dues, retry: () => ref.invalidate(duesProvider), builder: (_) => const SizedBox()));
    final due = dues.requireValue.where((d) => d.id == widget.id).firstOrNull;
    if (due == null) return const SubPage(title: 'Payment', children: [EmptyNote(title: 'Not found', body: 'This bill was removed, or it isn’t in your buildings.')]);
    final t = context.tone, j = due.json;
    return SubPage(
      title: due.toCheck ? 'Check this payment' : 'Rent bill',
      onRefresh: () => ref.refresh(duesProvider.future),
      footer: due.toCheck ? Column(mainAxisSize: MainAxisSize.min, children: [
        Btn(due.cash ? 'I have the cash' : 'Yes, I got it', busy: _busy, onTap: () => _review(due)),
        const SizedBox(height: 10),
        Btn('Not received', kind: BtnKind.danger, onTap: _busy ? null : () async {
          final reason = await showSheet<String>(context, title: 'What’s wrong with it?', builder: (_) => NoteForm(label: '${due.who.split(' ').first} will see this', hint: 'The amount doesn’t match, or it isn’t in my account', button: 'Send back'));
          if (reason != null) await _review(due, reason: reason);
        }),
      ]) : null,
      children: [
        Text(peso(due.toCheck ? due.sent : due.paid ? due.amount : due.left), style: TextStyle(fontSize: 44, height: 1.1, fontWeight: FontWeight.w600, letterSpacing: -1.7, color: t.ink)),
        const SizedBox(height: 4),
        Text(due.toCheck
            ? (due.cash ? 'Paying in cash for ${due.period}.' : 'Sent for ${due.period}. Look for it in your account before you confirm.')
            : due.paid ? 'Paid for ${due.period}.' : due.late ? '${due.period}, ${plural(due.daysLate, 'day')} late.' : 'Due ${fullDate(due.due)}.', style: Type.body.copyWith(color: t.body)),
        const Rule(),
        ContactRow(name: due.who, note: '${due.unit}, ${due.building}', phone: j.obj('tenant').str('phone'), personId: j.obj('tenant').id, unitId: j.obj('unit').id),
        const Rule(),
        if (due.toCheck && !due.cash) ...[
          if (j.str('transferReference').isNotEmpty) Fact('Reference', j.str('transferReference'), strong: true),
          if (due.sent != due.left) Fact('Still owed after this', peso(due.left - due.sent)),
          if (j.str('tenantPaymentNote').isNotEmpty) Fact('Their note', j.str('tenantPaymentNote')),
          const SizedBox(height: 10),
          if (j.flag('hasReceipt')) _Receipt(due.id) else const Notice('No receipt was attached.', mood: Mood.wait),
        ] else ...[
          if (j.number('baseRent') > 0) Fact('Rent', peso(j.number('baseRent'))),
          if (j.number('parkingFee') > 0) Fact('Parking', peso(j.number('parkingFee'))),
          if (j.number('utilityFee') > 0) Fact('Utilities', peso(j.number('utilityFee'))),
          Fact('Total', peso(due.amount), strong: true),
          if (j.number('paidAmount') > 0 && !due.paid) Fact('Paid so far', peso(j.number('paidAmount'))),
          if (due.paid && j.str('paymentMethod').isNotEmpty) Fact('Paid by', j.str('paymentMethod')),
          if (j.list('receipts').any((r) => !r.flag('voided'))) ...[const SizedBox(height: 16), Btn('Open receipt', kind: BtnKind.outline, onTap: () => openFile(context, ref.read(apiProvider), '/landlord/rentroll/${due.id}/receipt.pdf', 'Receipt ${due.who} ${due.period}'))],
        ],
      ],
    );
  }
}

class _Receipt extends ConsumerWidget {
  const _Receipt(this.id);
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) => Loaded(ref.watch(_receiptProvider(id)), retry: () => ref.invalidate(_receiptProvider(id)), builder: (bytes) {
    final pdf = bytes.length > 4 && bytes[0] == 0x25 && bytes[1] == 0x50;
    if (pdf) return Btn('Open the receipt', kind: BtnKind.outline, onTap: () => openFile(context, ref.read(apiProvider), '/landlord/rentroll/$id/evidence', 'Receipt'));
    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: GestureDetector(
        onTap: () => Navigator.of(context, rootNavigator: true).push(MaterialPageRoute<void>(fullscreenDialog: true, builder: (page) => Scaffold(
          backgroundColor: Colors.black, appBar: AppBar(backgroundColor: Colors.black, foregroundColor: Colors.white),
          body: InteractiveViewer(maxScale: 6, child: Center(child: Image.memory(bytes))),
        ))),
        child: Image.memory(bytes, width: double.infinity, fit: BoxFit.fitWidth, semanticLabel: 'The receipt. Tap to see it larger', errorBuilder: (_, _, _) => const Notice('This receipt can’t be shown.', mood: Mood.wait)),
      ),
    );
  });
}
