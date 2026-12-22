import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/json.dart';
import 'core/session.dart';
import 'features/account/account_screen.dart';
import 'features/account/notifications_screen.dart';
import 'features/account/password_screen.dart';
import 'features/account/profile_screen.dart';
import 'features/auth/code_screen.dart';
import 'features/auth/forgot_screen.dart';
import 'features/auth/sign_in_screen.dart';
import 'features/auth/sign_up_screen.dart';
import 'features/explore/bookings_screen.dart';
import 'features/explore/detail_screen.dart';
import 'features/explore/explore_screen.dart';
import 'features/explore/saved_screen.dart';
import 'features/home/announcements_screen.dart';
import 'features/home/home_screen.dart';
import 'features/messages/chat_screen.dart';
import 'features/messages/messages_screen.dart';
import 'features/papers/papers_screen.dart';
import 'features/rent/history_screen.dart';
import 'features/rent/pay_screen.dart';
import 'features/repairs/repair_screen.dart';
import 'features/repairs/repairs_screen.dart';
import 'features/repairs/report_screen.dart';
import 'features/work/bill_screen.dart';
import 'features/work/incoming_screen.dart';
import 'features/work/job_screen.dart';
import 'features/work/jobs_screen.dart';
import 'features/work/news_screen.dart';
import 'features/work/rent_roll_screen.dart';
import 'features/work/residents_screen.dart';
import 'shell.dart';

final _root = GlobalKey<NavigatorState>();

/// Tabs are switched to; anything else opens on top, so Back returns to where the person was.
void openPlace(GoRouter router, String place) => place == '/home' ? router.go(place) : unawaited(router.push(place));

final routerProvider = Provider<GoRouter>((ref) {
  final signedIn = ref.read(sessionProvider).signedIn;
  final router = GoRouter(
    navigatorKey: _root,
    initialLocation: signedIn ? '/home' : '/sign-in',
    redirect: (context, state) {
      const open = ['/sign-in', '/sign-up', '/forgot', '/code', '/explore', '/listing', '/home', '/messages', '/account'];
      final path = state.uri.path;
      final public = open.contains(path) || path.startsWith('/listing/');
      return !public && !ref.read(sessionProvider).signedIn ? '/sign-in' : null;
    },
    routes: [
      GoRoute(path: '/', redirect: (_, _) => '/home'),
      GoRoute(path: '/sign-in', builder: (_, _) => const SignInScreen()),
      GoRoute(path: '/sign-up', builder: (_, _) => const SignUpScreen()),
      GoRoute(path: '/forgot', builder: (_, _) => const ForgotScreen()),
      GoRoute(path: '/code', redirect: (_, state) => state.extra is CodeNeeded ? null : '/sign-in', builder: (_, state) => CodeScreen(needed: state.extra! as CodeNeeded)),
      StatefulShellRoute.indexedStack(
        builder: (_, _, shell) => Shell(shell: shell),
        branches: [
          StatefulShellBranch(routes: [GoRoute(path: '/explore', builder: (_, _) => const ExploreScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/messages', builder: (_, _) => const MessagesScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/account', builder: (_, _) => const AccountScreen())]),
        ],
      ),
      GoRoute(path: '/listing/:kind/:id', builder: (_, state) => DetailScreen(kind: state.pathParameters['kind']!, id: state.pathParameters['id']!, preview: state.extra is Map ? Json.of(state.extra) : null)),
      GoRoute(path: '/saved', builder: (_, _) => const SavedScreen()),
      GoRoute(path: '/bookings', builder: (_, _) => const BookingsScreen()),
      GoRoute(path: '/pay', builder: (_, _) => const PayScreen()),
      GoRoute(path: '/payments', builder: (_, _) => const HistoryScreen()),
      GoRoute(path: '/repairs', builder: (_, _) => const RepairsScreen()),
      GoRoute(path: '/repairs/new', builder: (_, _) => const ReportScreen()),
      GoRoute(path: '/repairs/:id', builder: (_, state) => RepairScreen(id: state.pathParameters['id']!)),
      GoRoute(path: '/work/rent', builder: (_, _) => const RentRollScreen()),
      GoRoute(path: '/work/rent/:id', builder: (_, state) => BillScreen(id: state.pathParameters['id']!)),
      GoRoute(path: '/work/repairs', builder: (_, _) => const JobsScreen()),
      GoRoute(path: '/work/repairs/:id', builder: (_, state) => JobScreen(id: state.pathParameters['id']!)),
      GoRoute(path: '/work/residents', builder: (_, _) => const ResidentsScreen()),
      GoRoute(path: '/work/bookings', builder: (_, _) => const IncomingScreen()),
      GoRoute(path: '/work/news', builder: (_, _) => const NewsScreen()),
      GoRoute(path: '/papers', builder: (_, _) => const PapersScreen()),
      GoRoute(path: '/announcements', builder: (_, _) => const AnnouncementsScreen()),
      GoRoute(path: '/chat/:kind/:id', builder: (_, state) => ChatScreen(kind: state.pathParameters['kind']!, id: state.pathParameters['id']!, title: state.uri.queryParameters['name'] ?? '')),
      GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen()),
      GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
      GoRoute(path: '/password', builder: (_, _) => const PasswordScreen()),
    ],
  );
  // Signed out (or the sign-in expired): leave whatever personal screen was open.
  ref.listen(sessionProvider, (before, now) {
    if ((before?.signedIn ?? false) && !now.signedIn) router.go('/sign-in');
  });
  ref.onDispose(router.dispose);
  return router;
});
