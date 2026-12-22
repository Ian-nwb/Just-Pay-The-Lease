import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api.dart';
import '../../core/files.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'company.dart';

Future<void> openPayBill(BuildContext context, WidgetRef ref, Json bill, Json lessor) async {
  if (await showSheet<bool>(context, title: 'Pay this bill', builder: (_) => _PayBill(bill, lessor)) != true) return;
  ref.invalidate(companyProvider);
  if (context.mounted) toast(context, 'Sent. The owner checks it, then the bill shows as paid.');
}

class _PayBill extends ConsumerStatefulWidget {
  const _PayBill(this.bill, this.lessor);
  final Json bill, lessor;
  @override
  ConsumerState<_PayBill> createState() => _PayBillState();
}

class _PayBillState extends ConsumerState<_PayBill> {
  late final _amount = TextEditingController(text: '${widget.bill.number('balance')}');
  final _reference = TextEditingController();
  String _method = 'bank_transfer';
  DateTime _paidOn = DateTime.now();
  XFile? _receipt;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _amount.dispose();
    _reference.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final amount = num.tryParse(_amount.text.replaceAll(',', '')) ?? 0, left = widget.bill.number('balance');
    final problem = amount <= 0 ? 'Enter how much you paid.' : amount > left ? 'Only ${peso(left)} is left on this bill.' : _receipt == null && _reference.text.trim().isEmpty ? 'Add a photo of the receipt or its reference number.' : null;
    if (problem != null) return setState(() => _error = problem);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(apiProvider).upload('/business/bills/${widget.bill.id}/proofs', field: 'receipt', files: [?_receipt], fields: {'amount': amount, 'paidOn': isoDay(_paidOn), 'method': _method, 'reference': _reference.text.trim()});
      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = errorText(error);
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tone, now = DateTime.now();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (final o in widget.lessor.list('paymentOptions'))
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: RowItem(
            title: '${o.str('name')}  ${o.str('accountNumber')}', subtitle: o.str('accountHolder'), last: true,
            trailing: IconBtn(Ic.copy, label: 'Copy the number', color: t.link, onTap: () => Clipboard.setData(ClipboardData(text: o.str('accountNumber').replaceAll(RegExp(r'[\s-]'), '')))),
          ),
        ),
      Field('How much did you pay?', controller: _amount, keyboard: const TextInputType.numberWithOptions(decimal: true), formatters: [FilteringTextInputFormatter.allow(RegExp('[0-9.,]'))]),
      const SizedBox(height: 16),
      Chips(options: const {'bank_transfer': 'Bank transfer', 'e_wallet': 'E-wallet', 'check': 'Check', 'cash': 'Cash'}, selected: _method, onSelect: (value) => setState(() => _method = value)),
      const SizedBox(height: 16),
      Btn('Paid ${MaterialLocalizations.of(context).formatMediumDate(_paidOn)}', kind: BtnKind.outline, icon: Ic.calendar, onTap: () async {
        final day = await showDatePicker(context: context, firstDate: DateTime(now.year - 1), lastDate: now, initialDate: _paidOn, helpText: 'Paid on');
        if (day != null) setState(() => _paidOn = day);
      }),
      const SizedBox(height: 16),
      Field('Reference number', controller: _reference, maxLength: 120),
      const SizedBox(height: 16),
      if (_receipt == null) Btn('Add a photo of the receipt', kind: BtnKind.outline, icon: Ic.camera, onTap: () async {
        final photo = await pickOnePhoto(context);
        if (photo != null) setState(() => _receipt = photo);
      }) else PickedPhoto(_receipt!, width: double.infinity, height: 200, onRemove: () => setState(() => _receipt = null)),
      if (_error != null) ...[const SizedBox(height: 14), Notice(_error!)],
      const SizedBox(height: 18),
      Btn('Send payment', busy: _busy, onTap: _send),
    ]);
  }
}
