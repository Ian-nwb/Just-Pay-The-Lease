import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/files.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'rent.dart';

class HistoryScreen extends ConsumerWidget {
  const HistoryScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: const PageHead('Payment history'),
    body: Loaded(ref.watch(rentProvider), retry: () => ref.invalidate(rentProvider), builder: (rent) => RefreshIndicator(
      onRefresh: () => ref.refresh(rentProvider.future),
      child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.fromLTRB(22, 6, 22, 24 + MediaQuery.paddingOf(context).bottom), children: [
        if (rent.bills.isEmpty) const EmptyNote(title: 'No payments yet', body: 'Your rent payments and receipts will be kept here.'),
        for (final bill in rent.bills)
          RowItem(
            title: bill.period.isEmpty ? fullDate(bill.due) : bill.period,
            subtitle: bill.paid ? 'Paid ${bill.json.str('paidAt').split(',').take(2).join(',')}' : 'Due ${dayMonth(bill.due)}',
            trailing: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(peso(bill.amount), style: Type.strong.copyWith(color: context.tone.ink)),
              const SizedBox(height: 3),
              Tag(bill.label.$1, mood: bill.label.$2),
            ]),
            onTap: () => _openBill(context, ref, bill),
          ),
      ]),
    )),
  );

  void _openBill(BuildContext context, WidgetRef ref, Bill bill) => showSheet<void>(context, title: bill.period.isEmpty ? 'Payment' : bill.period, builder: (sheet) {
    final j = bill.json;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (bill.inReview) const Padding(padding: EdgeInsets.only(bottom: 12), child: Notice('Your landlord is checking this payment.', mood: Mood.wait)),
      if (bill.rejected) Padding(padding: const EdgeInsets.only(bottom: 12), child: Notice(bill.rejection.isEmpty ? 'Your landlord couldn’t accept this receipt.' : 'Your landlord couldn’t accept this receipt: ${bill.rejection}')),
      if (j.number('baseRent') > 0) Fact('Rent', peso(j.number('baseRent'))),
      if (j.number('parkingFee') > 0) Fact('Parking', peso(j.number('parkingFee'))),
      if (j.number('utilityFee') > 0) Fact('Utilities', peso(j.number('utilityFee'))),
      Fact('Total', peso(bill.amount), strong: true),
      if (bill.open && j.number('paidAmount') > 0) Fact('Left to pay', peso(bill.left), strong: true),
      if (bill.due != null) Fact('Due', fullDate(bill.due)),
      if (bill.paid && j.str('method').isNotEmpty) Fact('Paid by', j.str('method')),
      if (j.str('transferReference').isNotEmpty) Fact('Reference', j.str('transferReference')),
      const SizedBox(height: 18),
      if (j.list('receipts').any((receipt) => !receipt.flag('voided')))
        Btn('Open receipt', onTap: () {
          Navigator.pop(sheet);
          openFile(context, ref.read(apiProvider), '/tenant/payments/${bill.id}/receipt.pdf', 'Rent receipt ${bill.period}');
        })
      else if (bill.open && !bill.inReview)
        Btn('Pay now', onTap: () {
          Navigator.pop(sheet);
          context.push('/pay');
        }),
    ]);
  });
}
