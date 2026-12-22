import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../home/home_screen.dart';
import 'inbox.dart';

class MessagesScreen extends ConsumerWidget {
  const MessagesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(sessionProvider.select((s) => s.user?.role));
    if (role == null) return const SignedOut(title: 'Messages', body: 'Sign in to write to landlords and hosts.', returnTo: '/messages');
    return AnnotatedRegion(
      value: barsFor(context),
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: Column(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(22, 12, 12, 8),
              child: TabTitle('Messages', action: role == Role.business || role == Role.other ? null : IconBtn(Ic.plus, label: 'New message', color: context.tone.link, onTap: () => _newMessage(context))),
            ),
            Expanded(
              child: Loaded(ref.watch(inboxProvider), retry: () => ref.invalidate(inboxProvider), builder: (items) => RefreshIndicator(
                onRefresh: () => ref.refresh(inboxProvider.future),
                child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(22, 0, 22, 24), children: [
                  if (items.isEmpty) EmptyNote(title: 'No messages yet', body: 'Write to a host from any listing and the conversation stays here.', button: 'Find a place', onTap: () => context.go('/explore')),
                  for (final item in items) _Row(item),
                ]),
              )),
            ),
          ]),
        ),
      ),
    );
  }

  Future<void> _newMessage(BuildContext context) async {
    final path = await showSheet<String>(context, title: 'Write to', builder: (_) => const _Contacts());
    if (path != null && context.mounted) context.push(path);
  }
}

class _Row extends StatelessWidget {
  const _Row(this.item);
  final InboxItem item;

  @override
  Widget build(BuildContext context) {
    final t = context.tone, unread = item.unread > 0;
    return MergeSemantics(
      child: InkWell(
        onTap: () => context.push(item.path),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 14),
          decoration: BoxDecoration(border: Border(bottom: BorderSide(color: t.line))),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Avatar(item.title, size: 48),
            const SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text(item.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.strong.copyWith(color: t.ink))),
                  const SizedBox(width: 10),
                  Text(shortWhen(item.at), style: Type.tiny.copyWith(fontSize: 14, color: unread ? t.link : t.muted, fontWeight: unread ? FontWeight.w600 : null)),
                ]),
                if (item.about.isNotEmpty) Text(item.about, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.tiny.copyWith(fontSize: 14, color: t.muted)),
                Row(children: [
                  Expanded(child: Text(item.preview, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: unread ? t.ink : t.body, fontWeight: unread ? FontWeight.w600 : null))),
                  if (unread) Container(
                    constraints: const BoxConstraints(minWidth: 22), height: 22, alignment: Alignment.center, padding: const EdgeInsets.symmetric(horizontal: 6), margin: const EdgeInsets.only(left: 8),
                    decoration: BoxDecoration(color: t.brand, borderRadius: BorderRadius.circular(11)),
                    child: Text('${item.unread}', semanticsLabel: '${item.unread} unread', textScaler: TextScaler.noScaling, style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600)),
                  ),
                ]),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

class _Contacts extends ConsumerWidget {
  const _Contacts();

  @override
  Widget build(BuildContext context, WidgetRef ref) => Loaded(ref.watch(contactsProvider), retry: () => ref.invalidate(contactsProvider), builder: (people) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    if (people.isEmpty) const EmptyNote(title: 'Nobody to write to yet', body: 'People from your building show up here once you’re connected to one.', top: 0),
    for (final (index, person) in people.indexed)
      RowItem(
        leading: Avatar(person.str('name')), title: person.str('name'), last: index == people.length - 1,
        subtitle: [roleNames[person.str('role')] ?? '', person.str('unitLabel', person.str('propertyName'))].where((s) => s.isNotEmpty).join(', '),
        onTap: () {
          // Continue an existing conversation instead of opening an empty one.
          final existing = (ref.read(inboxProvider).value ?? const <InboxItem>[]).where((item) => item.kind == 'thread' && item.otherId == person.id && item.about.endsWith(person.str('unitLabel', person.str('propertyName')))).firstOrNull;
          Navigator.pop(context, existing?.path ?? newChatPath(person));
        },
      ),
  ]));
}
