import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/icons.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../messages/inbox.dart';

/// Opens the conversation with someone, or starts one.
Future<void> writeTo(BuildContext context, WidgetRef ref, String personId, {String? unitId}) async {
  final thread = (ref.read(inboxProvider).value ?? const <InboxItem>[]).where((item) => item.kind == 'thread' && item.otherId == personId).firstOrNull;
  if (thread != null) {
    context.push(thread.path);
    return;
  }
  try {
    final people = (await ref.read(contactsProvider.future)).where((p) => p.id == personId).toList();
    final contact = people.where((p) => unitId == null || p.str('unitId') == unitId).firstOrNull ?? people.firstOrNull;
    if (!context.mounted) return;
    if (contact == null) {
      toast(context, 'You can’t message this person from here.');
    } else {
      context.push(newChatPath(contact));
    }
  } catch (error) {
    if (context.mounted) toast(context, errorText(error));
  }
}

/// A person with buttons to call and to write.
class ContactRow extends ConsumerWidget {
  const ContactRow({super.key, required this.name, required this.note, this.phone = '', this.personId = '', this.unitId});
  final String name, note, phone, personId;
  final String? unitId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone;
    return Row(children: [
      Avatar(name),
      const SizedBox(width: 14),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(name, style: Type.strong.copyWith(color: t.ink)),
          Text(note, style: Type.small.copyWith(color: t.body)),
        ]),
      ),
      if (phone.isNotEmpty) ...[const SizedBox(width: 8), IconBtn(Ic.phone, label: 'Call $name', background: t.soft, color: t.link, size: 21, onTap: () => launchUrl(Uri(scheme: 'tel', path: phone)))],
      if (personId.isNotEmpty) ...[
        const SizedBox(width: 8),
        IconBtn(Ic.chat, label: 'Message $name', background: t.soft, color: t.link, size: 21, onTap: () => writeTo(context, ref, personId, unitId: unitId)),
      ],
    ]);
  }
}
