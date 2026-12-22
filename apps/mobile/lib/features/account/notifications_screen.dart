import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../../router.dart';
import '../push/places.dart';
import '../push/push.dart';

final notificationsProvider = FutureProvider<({List<Json> items, int unread})>((ref) async {
  if (ref.watch(userIdProvider) == null) return (items: const <Json>[], unread: 0);
  final data = await ref.watch(apiProvider).get('/notifications');
  return (items: data.list('data'), unread: data.number('unreadCount').toInt());
});
final unreadNotificationsProvider = Provider<int>((ref) => ref.watch(notificationsProvider).value?.unread ?? 0);

/// Some titles start with an emoji on the web; the app has its own icons.
String _plain(String text) => text.replaceFirst(RegExp(r'^[^\p{L}\p{N}“"₱]+', unicode: true), '');

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(notificationsProvider);
    Future<void> mark(String path) async {
      try {
        await ref.read(apiProvider).patch(path);
        ref.invalidate(notificationsProvider);
      } catch (error) {
        if (context.mounted) toast(context, errorText(error));
      }
    }

    final role = ref.watch(sessionProvider.select((s) => s.user?.role));
    String? place(Json item) => placeFor(role, item);

    return Scaffold(
      appBar: PageHead('Notifications', action: (value.value?.unread ?? 0) > 0 ? Padding(padding: const EdgeInsets.only(right: 10), child: LinkBtn('Mark all read', onTap: () => mark('/notifications/read-all'))) : null),
      body: Loaded(value, retry: () => ref.invalidate(notificationsProvider), builder: (data) => RefreshIndicator(
        onRefresh: () => ref.refresh(notificationsProvider.future),
        child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: EdgeInsets.fromLTRB(22, 6, 22, 24 + MediaQuery.paddingOf(context).bottom), children: [
          if (ref.watch(pushProvider) == PushState.off) ...[
            const SizedBox(height: 6),
            const Notice('Alerts are off on this phone. You only see news when you open the app.', mood: Mood.wait),
            const SizedBox(height: 10),
            Btn('Turn on alerts', kind: BtnKind.outline, icon: Ic.bell, onTap: () => ref.read(pushProvider.notifier).turnOn()),
            const SizedBox(height: 8),
          ],
          if (data.items.isEmpty) const EmptyNote(title: 'Nothing new', body: 'News about your rent, repairs and bookings shows up here.'),
          for (final item in data.items)
            RowItem(
              leading: AppIcon(switch (item.str('type')) { 'maintenance' => Ic.wrench, 'payment' => Ic.coins, 'lease' || 'compliance' => Ic.file, 'announcement' => Ic.megaphone, _ => Ic.bell }, color: item.flag('read') ? context.tone.muted : context.tone.link),
              title: _plain(item.str('title')), unread: !item.flag('read'), arrow: place(item) != null,
              subtitle: item.str('body'), trailing: Text(shortWhen(item.date('createdAt')), style: Type.tiny.copyWith(color: context.tone.muted)),
              onTap: item.flag('read') && place(item) == null ? null : () {
                if (!item.flag('read')) mark('/notifications/${item.id}/read');
                if (place(item) case final to?) openPlace(GoRouter.of(context), to);
              },
            ),
        ]),
      )),
    );
  }
}
