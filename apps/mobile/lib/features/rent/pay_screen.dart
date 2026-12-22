import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api.dart';
import '../../core/files.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../home/resident.dart';
import 'rent.dart';

class PayScreen extends ConsumerWidget {
  const PayScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final rent = ref.watch(rentProvider), options = ref.watch(payOptionsProvider);
    final both = rent.hasValue && options.hasValue ? AsyncData((rent.requireValue, options.requireValue)) : rent.hasError ? AsyncError<(Rent, List<Json>)>(rent.error!, rent.stackTrace!) : options.hasError ? AsyncError<(Rent, List<Json>)>(options.error!, options.stackTrace!) : const AsyncLoading<(Rent, List<Json>)>();
    if (!both.hasValue) {
      return Scaffold(appBar: const PageHead('Pay rent'), body: Loaded(both, builder: (_) => const SizedBox(), retry: () {
        ref.invalidate(rentProvider);
        ref.invalidate(payOptionsProvider);
      }));
    }
    final (data, methods) = both.requireValue;
    final landlord = ref.watch(dashProvider).value?.obj('landlord').str('name').split(' ').first ?? '';
    return _Pay(data, methods, landlord.isEmpty ? 'Your landlord' : landlord);
  }
}

class _Pay extends ConsumerStatefulWidget {
  const _Pay(this.rent, this.options, this.landlord);
  final Rent rent;
  final List<Json> options;
  final String landlord;
  @override
  ConsumerState<_Pay> createState() => _PayState();
}

class _PayState extends ConsumerState<_Pay> {
  static const _cash = 'cash';
  late String _method = widget.options.firstOrNull?.id ?? _cash;
  final _reference = TextEditingController(), _amount = TextEditingController();
  final _scroll = ScrollController();
  bool _partial = false, _busy = false, _sent = false;
  XFile? _receipt;
  String? _error;

  @override
  void dispose() {
    _reference.dispose();
    _scroll.dispose();
    _amount.dispose();
    super.dispose();
  }

  Rent get _rent => widget.rent;

  static String _channel(Json option) => switch (option.str('optionType')) { 'bank_account' => 'bank_transfer', 'ewallet' => 'ewallet_transfer', _ => 'qr_transfer' };

  Future<void> _send() async {
    final amount = _partial ? num.tryParse(_amount.text.replaceAll(',', '')) ?? 0 : _rent.amountDue;
    final cash = _method == _cash;
    final problem = amount <= 0 ? 'Enter how much you’re paying.'
        : amount > _rent.amountDue ? 'You owe ${peso(_rent.amountDue)}. Enter that or less.'
        : !cash && _receipt == null ? 'Add a photo of your receipt.'
        : !cash && _reference.text.trim().length < 4 ? 'Enter the reference number from your receipt.'
        : null;
    if (problem != null) return setState(() => _error = problem);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final api = ref.read(apiProvider);
      // The month's bill is only created once someone actually pays it.
      final id = _rent.openBill?.id ?? (await api.post('/tenant/payments/current-invoice')).obj('data').id;
      if (id.isEmpty) throw const ApiError('This month’s bill isn’t ready yet. Try again.');
      if (cash) {
        await api.post('/tenant/payments/$id/pay-onsite', {'amount': amount, 'note': ''});
      } else {
        final option = widget.options.firstWhere((o) => o.id == _method);
        await api.upload('/tenant/payments/$id/submit', field: 'receipt', files: [_receipt!], fields: {
          'channel': _channel(option), 'optionId': option.id, 'amount': amount, 'transferReference': _reference.text.trim(), 'note': '',
        });
      }
      HapticFeedback.mediumImpact();
      ref.invalidate(dashProvider);
      if (mounted) setState(() => _sent = true);
    } catch (error) {
      if (mounted) setState(() => _error = errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _addReceipt() async {
    final photo = await pickOnePhoto(context);
    if (photo == null || !mounted) return;
    setState(() {
      _receipt = photo;
      _error = null;
    });
    // On to the next thing to fill in, which may be below the screen.
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (_scroll.hasClients) await _scroll.animateTo(_scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
    });
  }

  void _done() {
    ref.invalidate(rentProvider);
    context.canPop() ? context.pop() : context.go('/home');
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tone, body = Type.body.copyWith(color: t.body), cash = _method == _cash;
    if (_sent) {
      return PopScope(
        onPopInvokedWithResult: (_, _) => ref.invalidate(rentProvider),
        child: SubPage(title: 'Pay rent', footer: Btn('Done', onTap: _done), children: [
          const SizedBox(height: 24),
          Align(alignment: Alignment.centerLeft, child: Container(width: 56, height: 56, alignment: Alignment.center, decoration: BoxDecoration(color: t.okSoft, shape: BoxShape.circle), child: AppIcon(Ic.check, color: t.ok, size: 30, weight: 2.4))),
          const SizedBox(height: 18),
          Text(cash ? '${widget.landlord} has been told' : 'Receipt sent', style: Type.display.copyWith(color: t.ink)),
          const SizedBox(height: 8),
          Text(cash ? 'Hand over the cash. Your rent shows as paid once ${widget.landlord} confirms it.' : '${widget.landlord} checks it, then your rent shows as paid. We’ll notify you.', style: body),
        ]),
      );
    }

    final bill = _rent.openBill;
    if (bill?.inReview ?? false) {
      return SubPage(title: 'Pay rent', footer: Btn('See your payments', kind: BtnKind.outline, onTap: () => context.pushReplacement('/payments')), children: [
        _Amount(bill!.json.numberOrNull('submittedAmount') ?? bill.left),
        const SizedBox(height: 8),
        Text('You sent this for ${bill.period}. ${widget.landlord} is checking it.', style: body),
      ]);
    }
    if (_rent.amountDue <= 0) {
      return SubPage(title: 'Pay rent', children: const [EmptyNote(title: 'Nothing to pay', body: 'You’re all paid up.')]);
    }

    return SubPage(
      title: 'Pay rent', scroll: _scroll,
      onRefresh: () => ref.refresh(rentProvider.future),
      error: _error, footer: !cash && _receipt == null ? Btn('Add your receipt', icon: Ic.camera, onTap: _addReceipt) : Btn(cash ? 'Tell ${widget.landlord}' : 'Send receipt', busy: _busy, onTap: _send),
      children: [
        _Amount(_rent.amountDue),
        const SizedBox(height: 8),
        Text(_sentence(), style: body),
        if (bill?.rejected ?? false) ...[
          const SizedBox(height: 14),
          Notice('${widget.landlord} couldn’t accept your last receipt${bill!.rejection.isEmpty ? '' : ': ${bill.rejection}'}. Send a new one.'),
        ],
        if (!_partial) LinkBtn('Pay a different amount', onTap: () => setState(() => _partial = true)) else ...[
          const SizedBox(height: 14),
          Field('How much are you paying?', controller: _amount, hint: '₱', keyboard: const TextInputType.numberWithOptions(decimal: true), formatters: [FilteringTextInputFormatter.allow(RegExp('[0-9.,]'))]),
        ],
        SectionTitle('How are you paying?', top: _partial ? 22 : 8),
        for (final option in widget.options) ...[
          ChoiceCard(
            title: option.str('displayName', option.str('providerName', 'Transfer')),
            subtitle: switch (option.str('optionType')) { 'qr' => 'Scan with GCash, Maya or your bank', 'bank_account' => 'Bank transfer', _ => 'E-wallet' },
            selected: _method == option.id, onTap: () => setState(() => _method = option.id),
          ),
          if (_method == option.id) _PayTo(option),
          const SizedBox(height: 10),
        ],
        ChoiceCard(title: 'Cash', subtitle: 'Hand it over and ask for confirmation', selected: cash, onTap: () => setState(() => _method = _cash)),
        if (!cash) ...[
          const SectionTitle('Receipt'),
          if (_receipt == null)
            _ReceiptBox(onTap: _addReceipt)
          else
            PickedPhoto(_receipt!, width: double.infinity, height: 220, onRemove: () => setState(() => _receipt = null)),
          const SizedBox(height: 16),
          Field('Reference number', controller: _reference, hint: 'From your bank or e-wallet receipt', maxLength: 120, action: TextInputAction.done),
          const SizedBox(height: 12),
          Text('${widget.landlord} checks it, then your rent shows as paid.', style: Type.small.copyWith(color: t.body)),
        ],
      ],
    );
  }

  /// "Rent ₱68,000 and parking ₱6,000 for January, due on January 5."
  String _sentence() {
    final source = _rent.openBill?.json ?? _rent.statement, due = _rent.dueDate, bill = _rent.openBill;
    if (bill != null && bill.json.number('paidAmount') > 0) return 'Left to pay for ${bill.period}. You’ve paid ${peso(bill.json.number('paidAmount'))} of ${peso(bill.amount)}.';
    final parts = [
      if (source.number('baseRent') > 0) 'Rent ${peso(source.number('baseRent'))}',
      if (source.number('parkingFee') > 0) 'parking ${peso(source.number('parkingFee'))}',
      if (source.number('utilityFee') > 0) 'utilities ${peso(source.number('utilityFee'))}',
    ];
    final what = parts.isEmpty ? 'Rent' : parts.length == 1 ? parts.first : '${parts.sublist(0, parts.length - 1).join(', ')} and ${parts.last}';
    return '$what${due == null ? '' : ' for ${monthName(due)}, ${bill?.late ?? false ? 'was due' : 'due'} on ${dayMonth(due)}'}.';
  }
}

class _Amount extends StatelessWidget {
  const _Amount(this.amount);
  final num amount;
  @override
  Widget build(BuildContext context) => FittedBox(
    fit: BoxFit.scaleDown, alignment: Alignment.centerLeft,
    child: Text(peso(amount), style: TextStyle(fontSize: 50, height: 1.05, fontWeight: FontWeight.w600, letterSpacing: -2, color: context.tone.ink)),
  );
}

/// Where to send the money for the chosen way of paying.
class _PayTo extends StatelessWidget {
  const _PayTo(this.option);
  final Json option;

  @override
  Widget build(BuildContext context) {
    final t = context.tone, number = option.str('accountNumber');
    return Container(
      width: double.infinity, margin: const EdgeInsets.only(top: 8), padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: t.sunk, borderRadius: BorderRadius.circular(14)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (option.str('qrImageUrl').isNotEmpty) ...[
          Center(child: Container(color: Colors.white, padding: const EdgeInsets.all(12), child: Image.network(option.str('qrImageUrl'), width: 230, height: 230, fit: BoxFit.contain, semanticLabel: 'QR code to pay', errorBuilder: (_, _, _) => const SizedBox(width: 230, height: 80, child: Center(child: Text('The QR code didn’t load.')))))),
          const SizedBox(height: 12),
        ],
        if (number.isNotEmpty)
          Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                SelectableText(number, style: Type.section.copyWith(color: t.ink)),
                Text([option.str('accountHolder'), option.str('branch')].where((s) => s.isNotEmpty).join(', '), style: Type.small.copyWith(color: t.body)),
              ]),
            ),
            IconBtn(Ic.copy, label: 'Copy the number', color: t.link, onTap: () async {
              await Clipboard.setData(ClipboardData(text: number.replaceAll(RegExp(r'[\s-]'), '')));
              if (context.mounted) toast(context, 'Number copied.');
            }),
          ]),
        if (option.str('instructions').isNotEmpty) ...[
          if (number.isNotEmpty) const SizedBox(height: 8),
          Text(option.str('instructions'), style: Type.small.copyWith(color: t.body)),
        ],
      ]),
    );
  }
}

class _ReceiptBox extends StatelessWidget {
  const _ReceiptBox({required this.onTap});
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return Semantics(
      button: true,
      child: CustomPaint(
        painter: _Dashes(t.muted),
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            borderRadius: BorderRadius.circular(14), onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 92),
              child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                AppIcon(Ic.camera, color: t.link),
                const SizedBox(width: 12),
                Flexible(child: Text('Take or choose a photo', style: Type.strong.copyWith(color: t.link))),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

class _Dashes extends CustomPainter {
  const _Dashes(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = color..style = PaintingStyle.stroke..strokeWidth = 1.5;
    final path = Path()..addRRect(RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(14)));
    for (final metric in path.computeMetrics()) {
      for (var at = 0.0; at < metric.length; at += 9) {
        canvas.drawPath(metric.extractPath(at, at + 5), paint);
      }
    }
  }

  @override
  bool shouldRepaint(_Dashes old) => old.color != color;
}
