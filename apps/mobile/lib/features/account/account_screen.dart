import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/config.dart';
import '../../core/icons.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../home/home_screen.dart';
import 'notifications_screen.dart';

class AccountScreen extends ConsumerWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(sessionProvider).user;
    if (user == null) return const SignedOut(title: 'Account', body: 'Sign in to see your bookings, saved places and details.', returnTo: '/account');
    final t = context.tone, role = user.role, alerts = ref.watch(unreadNotificationsProvider);
    final member = role == Role.resident || role == Role.landlord || role == Role.business;
    final others = [for (final r in user.roles) if (r != user.json.str('role') && const ['tenant', 'landlord'].contains(r)) r];
    Widget row(Ic icon, String title, String path, {String? note, bool last = false}) => RowItem(leading: AppIcon(icon, color: t.link), title: title, subtitle: note, last: last, onTap: () => context.push(path));
    Widget web(String title, String path, {bool last = false}) => RowItem(title: title, last: last, onTap: () => launchUrl(Uri.parse('${Config.webUrl}$path'), mode: LaunchMode.inAppBrowserView));

    return AnnotatedRegion(
      value: barsFor(context),
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: ListView(padding: const EdgeInsets.fromLTRB(22, 12, 22, 32), children: [
            const TabTitle('Account'),
            const SizedBox(height: 18),
            Row(children: [
              Avatar(user.name, size: 60),
              const SizedBox(width: 16),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(user.name, style: Type.title.copyWith(color: t.ink)),
                  Text(user.email, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: t.body)),
                  Text(switch (role) { Role.resident => 'Resident', Role.landlord => 'Landlord', Role.manager => 'Property manager', Role.technician => 'Technician', Role.business => 'Company', Role.other => 'JPTL team' }, style: Type.small.copyWith(color: t.muted)),
                ]),
              ),
            ]),
            const SizedBox(height: 20),
            if (role == Role.resident || role == Role.landlord) row(Ic.calendar, 'Your bookings', '/bookings'),
            if (member) row(Ic.save, 'Saved places', '/saved'),
            if (role == Role.resident) row(Ic.wrench, 'Repairs', '/repairs'),
            row(Ic.bell, 'Notifications', '/notifications', note: alerts > 0 ? '$alerts new' : null),
            row(Ic.user, 'Your details', '/profile'),
            row(Ic.lock, 'Change password', '/password', last: true),
            for (final other in others) ...[const SizedBox(height: 18), _Switch(other)],
            const SectionTitle('About', top: 30, bottom: 2),
            web('Terms', '/terms'),
            web('Privacy policy', '/privacy', last: true),
            const SizedBox(height: 20),
            Btn('Sign out', kind: BtnKind.outline, icon: Ic.signOut, onTap: () async {
              if (await confirm(context, title: 'Sign out?', body: 'You’ll need your password to come back.', action: 'Sign out')) await ref.read(sessionProvider.notifier).signOut();
            }),
          ]),
        ),
      ),
    );
  }
}

/// For accounts that both rent and host.
class _Switch extends ConsumerStatefulWidget {
  const _Switch(this.role);
  final String role;
  @override
  ConsumerState<_Switch> createState() => _SwitchState();
}

class _SwitchState extends ConsumerState<_Switch> {
  bool _busy = false;

  @override
  Widget build(BuildContext context) => Btn('Switch to ${widget.role == 'landlord' ? 'hosting' : 'renting'}', kind: BtnKind.outline, icon: Ic.swap, busy: _busy, onTap: () async {
    setState(() => _busy = true);
    try {
      await ref.read(sessionProvider.notifier).switchRole(widget.role);
      if (context.mounted) context.go('/home');
    } catch (error) {
      if (context.mounted) toast(context, errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  });
}
