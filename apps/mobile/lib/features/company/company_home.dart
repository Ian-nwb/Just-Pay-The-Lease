import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/files.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../account/notifications_screen.dart';
import '../papers/sign_sheet.dart';
import '../work/contact_row.dart';
import '../work/work_home.dart';
import 'company.dart';
import 'pay_bill_sheet.dart';

class CompanyHome extends ConsumerWidget {
  const CompanyHome({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone;
    return AnnotatedRegion(
      value: barsFor(context),
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: Loaded(ref.watch(companyProvider), retry: () => ref.invalidate(companyProvider), builder: (c) => RefreshIndicator(
            onRefresh: () {
              ref.invalidate(notificationsProvider);
              return ref.refresh(companyProvider.future);
            },
            child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(22, 12, 22, 32), children: [
              const TabTitle('My space', action: BellButton()),
              const SizedBox(height: 10),
              Text(c.toPay > 0 ? '${peso(c.toPay)} to pay${c.overdue > 0 ? c.overdue == c.toPay ? ', and it’s late' : ', ${peso(c.overdue)} of it late' : ''}.' : 'Nothing to pay right now.', style: Type.section.copyWith(color: c.overdue > 0 ? t.danger : t.body, fontWeight: FontWeight.w500)),
              if (c.openBills.isNotEmpty) const SizedBox(height: 6),
              for (final bill in c.openBills) _Bill(c, bill),
              const SectionTitle('Where you lease', bottom: 2),
              if (c.leases.isEmpty) Text('Your leases show up here once a land owner adds your company.', style: Type.body.copyWith(color: t.body)),
              for (final lease in c.leases) _Lease(c, lease),
              if (c.permits.isNotEmpty) ...[
                const SectionTitle('Permits', bottom: 2),
                for (final p in c.permits)
                  RowItem(
                    title: p.str('name', permitNames[p.str('type')] ?? 'Permit'), subtitle: p.date('expiresOn') == null ? 'No expiry' : '${p.str('status') == 'expired' ? 'Expired' : 'Expires'} ${fullDate(p.date('expiresOn'))}',
                    trailing: switch (p.str('status')) { 'expired' => const Tag('Expired', mood: Mood.bad), 'expiring' || 'expiring_soon' => const Tag('Renew soon', mood: Mood.wait), _ => const Tag('Valid', mood: Mood.good) },
                  ),
              ],
              if (c.documents.isNotEmpty) ...[
                const SectionTitle('Papers', bottom: 2),
                for (final d in c.documents) _Paper(d),
              ],
              if (c.bills.any((b) => b.number('balance') <= 0)) ...[
                const SectionTitle('Paid', bottom: 2),
                for (final b in c.bills.where((b) => b.number('balance') <= 0).take(12)) RowItem(title: _period(b), subtitle: c.lease(b.str('leaseId')).str('siteName'), trailing: Text(peso(b.number('netDue')), style: Type.strong.copyWith(color: t.ink))),
              ],
            ]),
          )),
        ),
      ),
    );
  }
}

String _period(Json bill) => '${dayMonth(bill.date('periodStart'))} to ${dayMonth(bill.date('periodEnd'))}';

class _Bill extends ConsumerWidget {
  const _Bill(this.company, this.bill);
  final Company company;
  final Json bill;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone, lease = company.lease(bill.str('leaseId')), waiting = company.waiting(bill), refused = company.refused(bill), late = bill.str('status') == 'overdue';
    return Container(
      margin: const EdgeInsets.only(top: 12), padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(color: t.surface, borderRadius: BorderRadius.circular(18), border: Border.all(color: t.line)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(lease.str('siteName', 'Lease'), style: Type.strong.copyWith(color: t.ink))),
          Tag(late ? 'Late' : 'Due ${dayMonth(bill.date('dueDate'))}', mood: late ? Mood.bad : Mood.wait),
        ]),
        const SizedBox(height: 4),
        Text(peso(bill.number('balance')), style: TextStyle(fontSize: 30, height: 1.2, fontWeight: FontWeight.w600, letterSpacing: -0.9, color: t.ink)),
        const SizedBox(height: 2),
        Text('${_period(bill)}. Rent ${peso(bill.number('rent'))}${bill.number('vat') > 0 ? ', plus VAT ${peso(bill.number('vat'))}' : ''}${bill.number('withholding') > 0 ? ', less tax withheld ${peso(bill.number('withholding'))}' : ''}.', style: Type.small.copyWith(color: t.body)),
        const SizedBox(height: 14),
        if (refused != null) ...[Notice('Your last payment wasn’t accepted${refused.str('rejectReason').isEmpty ? '' : ': ${refused.str('rejectReason')}'}.'), const SizedBox(height: 12)],
        if (waiting != null) Notice('You sent ${peso(waiting.number('amount'))}. The owner is checking it.${waiting.number('amount') < bill.number('balance') ? ' You can send the rest after that.' : ''}', mood: Mood.wait)
        else Btn('Pay this bill', onTap: () => openPayBill(context, ref, bill, company.lessorOf(lease))),
      ]),
    );
  }
}

class _Paper extends ConsumerWidget {
  const _Paper(this.paper);
  final Json paper;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signed = paper.str('signing') == 'signed', mine = paper.list('signatures').any((s) => s.str('party') == 'company'), toSign = paper.str('signing') == 'waiting' && !mine;
    void open() => openFile(context, ref.read(apiProvider), '/business/documents/${paper.id}/file${signed ? '?signed=1' : ''}', paper.str('name', 'Document'));
    return RowItem(
      leading: AppIcon(Ic.file, color: context.tone.link), title: paper.str('name', 'Document'), subtitle: fullDate(paper.date('createdAt')),
      trailing: toSign ? const Tag('Sign this', mood: Mood.wait) : signed ? const Tag('Signed', mood: Mood.good) : mine ? const Tag('Waiting for owner') : null,
      onTap: toSign ? () => openSign(context, ref, paper, openFirst: open, company: true) : open,
    );
  }
}

class _Lease extends StatelessWidget {
  const _Lease(this.company, this.lease);
  final Company company;
  final Json lease;

  @override
  Widget build(BuildContext context) {
    final lessor = company.lessorOf(lease), l = lease;
    return RowItem(
      leading: AppIcon(Ic.building, color: context.tone.link), title: l.str('siteName', 'Lease'), subtitle: '${l.str('parcelLabel')}, until ${fullDate(l.date('endDate'))}',
      onTap: () => showSheet<void>(context, title: '${l.str('siteName')}, ${l.str('parcelLabel')}', builder: (_) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(l.str('siteAddress'), style: Type.body.copyWith(color: context.tone.body)),
        const Rule(space: 14),
        if (lessor.isNotEmpty) ...[ContactRow(name: lessor.str('name'), note: 'Land owner', phone: lessor.str('phone')), const Rule(space: 14)],
        Fact('Rent now', '${peso(l.number('currentMonthlyRent'))} a month'),
        Fact('Area', plural(l.number('billedAreaSqm'), 'sqm', 'sqm')),
        Fact('Started', fullDate(l.date('startDate'))),
        Fact('Ends', fullDate(l.date('endDate'))),
        if (l.obj('nextIncrease').isNotEmpty) Fact('Next increase', '${fullDate(l.obj('nextIncrease').date('date') ?? l.obj('nextIncrease').date('from'))}, ${peso(l.obj('nextIncrease').number('monthlyRent'))}'),
        if (l.date('renewalNoticeBy') != null) Fact('Say if you’ll renew by', fullDate(l.date('renewalNoticeBy'))),
        Fact('Deposit', peso(l.number('depositAmount'))),
      ])),
    );
  }
}
