import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/files.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'lease_requests.dart';
import 'papers.dart';
import 'send_paper.dart';
import 'sign_sheet.dart';

class PapersScreen extends ConsumerWidget {
  const PapersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final lease = ref.watch(leaseProvider), papers = ref.watch(papersProvider), api = ref.read(apiProvider);
    return SubPage(
      title: 'Lease and papers',
      onRefresh: () async {
        ref.invalidate(papersProvider);
        ref.invalidate(leaseProvider);
        await ref.read(leaseProvider.future);
      },
      footer: Btn('Send a paper', kind: BtnKind.outline, icon: Ic.camera, onTap: () => openSendPaper(context, ref)),
      children: [
        Loaded(lease, retry: () => ref.invalidate(leaseProvider), builder: (data) => data == null ? const EmptyNote(title: 'No lease yet', body: 'Your lease shows up here once your landlord sets it up.', top: 12) : _Lease(data)),
        const SectionTitle('Your papers'),
        Loaded(papers, retry: () => ref.invalidate(papersProvider), builder: (all) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (all.mine.isEmpty) Text('Nothing here yet. Send an ID, insurance or anything your landlord asks for.', style: Type.body.copyWith(color: context.tone.body)),
          for (final (index, paper) in all.mine.indexed) _Paper(paper, last: index == all.mine.length - 1),
          if (all.building.isNotEmpty) ...[
            const SectionTitle('Building rules'),
            for (final (index, policy) in all.building.indexed)
              RowItem(
                leading: AppIcon(Ic.file, color: context.tone.link), title: policy.str('title', policy.str('name', 'Building rules')), subtitle: policy.str('description'), last: index == all.building.length - 1,
                onTap: () => openFile(context, api, '/tenant/documents/policies/${policy.id}/file', policy.str('title', 'Building rules')),
              ),
          ],
        ])),
      ],
    );
  }
}

class _Lease extends ConsumerWidget {
  const _Lease(this.lease);
  final Json lease;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone, end = lease.date('leaseEnd'), openEnded = lease.str('leaseType') == 'indefinite' || end == null;
    final days = lease.number('daysRemaining').toInt();
    bool waiting(String key) => lease.list(key).any((request) => request.str('status') == 'pending');
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(openEnded ? 'No end date' : lease.flag('isLeaseExpired') ? 'Ended ${fullDate(end)}' : 'Until ${fullDate(end)}', style: Type.display.copyWith(color: t.ink)),
      const SizedBox(height: 4),
      Text([
        '${lease.str('unitLabel')}, ${lease.str('propertyName')}.',
        if (!openEnded && days > 0) '${plural(days, 'day')} left.',
      ].join(' '), style: Type.body.copyWith(color: t.body)),
      const Rule(space: 16),
      Fact('Started', fullDate(lease.date('leaseStart'))),
      Fact('Rent', '${peso(lease.number('monthlyRent'))} a month'),
      if (lease.flag('hasParking')) Fact('Parking ${lease.str('parkingSpot')}'.trim(), '${peso(lease.number('parkingFee'))} a month'),
      Fact('Deposit', peso(lease.number('securityDeposit'))),
      const SizedBox(height: 14),
      Btn('Open your lease', onTap: () => openFile(context, ref.read(apiProvider), '/tenant/lease/document', 'Lease ${lease.str('unitLabel')}')),
      const SizedBox(height: 6),
      if (waiting('extensionRequests')) const Padding(padding: EdgeInsets.only(top: 10), child: Notice('Your landlord is looking at your request to renew.', mood: Mood.wait))
      else if (!openEnded && lease.flag('isRenewalWindowOpen')) LinkBtn('Ask to renew', onTap: () => openRenew(context, ref))
      else if (!openEnded && lease.date('renewalWindowOpensAt') != null && days > 0)
        Padding(padding: const EdgeInsets.only(top: 6), child: Text('You can ask to renew from ${fullDate(lease.date('renewalWindowOpensAt'))}.', style: Type.small.copyWith(color: t.muted))),
      if (waiting('terminationRequests')) const Padding(padding: EdgeInsets.only(top: 10), child: Notice('Your landlord is looking at your request to move out early.', mood: Mood.wait))
      else if (!lease.flag('isLeaseExpired')) LinkBtn('Ask to move out early', color: t.body, onTap: () => openMoveOut(context, ref, end)),
    ]);
  }
}

class _Paper extends ConsumerWidget {
  const _Paper(this.paper, {required this.last});
  final Json paper;
  final bool last;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final toSign = needsSignature(paper), signed = paper.obj('signingRecord').str('signedAt').isNotEmpty;
    final (label, mood) = toSign ? ('Sign this', Mood.wait) : signed ? ('Signed', Mood.good) : switch (paper.str('status')) { 'Verified' => ('Accepted', Mood.good), 'Rejected' => ('Not accepted', Mood.bad), _ => ('Being checked', Mood.plain) };
    void open() => openFile(context, ref.read(apiProvider), '/tenant/documents/${paper.id}/file${paper.flag('hasSignedCopy') ? '?version=signed' : ''}', paper.str('name', 'Document'));
    return RowItem(
      leading: AppIcon(Ic.file, color: context.tone.link), title: paper.str('name', paper.str('type', 'Document')), last: last,
      subtitle: paper.str('status') == 'Rejected' && paper.str('rejectionReason').isNotEmpty ? paper.str('rejectionReason') : '${paper.str('type')}, ${paper.str('date')}',
      trailing: Tag(label, mood: mood),
      onTap: toSign ? () => openSign(context, ref, paper, openFirst: open) : open,
    );
  }
}
