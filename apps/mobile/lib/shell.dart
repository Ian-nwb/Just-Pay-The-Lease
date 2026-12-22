import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/icons.dart';
import 'core/session.dart';
import 'core/theme.dart';
import 'features/messages/inbox.dart';

/// The four tabs. The second one is a different screen for each kind of account.
class Shell extends ConsumerWidget {
  const Shell({super.key, required this.shell});
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone;
    final role = ref.watch(sessionProvider.select((s) => s.user?.role));
    final unread = ref.watch(unreadProvider);
    final tabs = [
      ('Explore', Ic.search),
      switch (role) {
        null || Role.resident => ('My home', Ic.door),
        Role.landlord || Role.manager => ('Rentals', Ic.building),
        Role.technician => ('Repairs', Ic.wrench),
        _ => ('My space', Ic.building),
      },
      ('Messages', Ic.chat),
      ('Account', Ic.user),
    ];
    return Scaffold(
      body: shell,
      bottomNavigationBar: Container(
        decoration: BoxDecoration(color: t.surface, border: Border(top: BorderSide(color: t.line))),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 62,
            child: Row(children: [
              for (final (index, (name, icon)) in tabs.indexed)
                Expanded(
                  child: Semantics(
                    button: true, selected: index == shell.currentIndex,
                    label: index == 2 && unread > 0 ? '$name, $unread unread' : name, excludeSemantics: true,
                    child: InkResponse(
                      radius: 44,
                      onTap: () => shell.goBranch(index, initialLocation: index == shell.currentIndex),
                      child: _Tab(name: name, icon: icon, on: index == shell.currentIndex, dot: index == 2 && unread > 0),
                    ),
                  ),
                ),
            ]),
          ),
        ),
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({required this.name, required this.icon, required this.on, required this.dot});
  final String name;
  final Ic icon;
  final bool on, dot;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    final color = on ? t.link : t.muted;
    return Column(mainAxisAlignment: MainAxisAlignment.center, children: [
      Stack(clipBehavior: Clip.none, children: [
        AppIcon(icon, color: color, size: 25, weight: on ? 2.3 : 1.7),
        if (dot) Positioned(right: -3, top: -2, child: Container(width: 11, height: 11, decoration: BoxDecoration(color: t.danger, shape: BoxShape.circle, border: Border.all(color: t.surface, width: 2)))),
      ]),
      const SizedBox(height: 4),
      Text(name, maxLines: 1, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.2), style: TextStyle(fontSize: 12, height: 1.25, color: color, fontWeight: on ? FontWeight.w600 : FontWeight.w500)),
    ]);
  }
}
