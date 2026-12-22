import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../auth/sign_in_screen.dart';
import '../company/company_home.dart';
import '../work/jobs_screen.dart';
import '../work/work_home.dart';
import 'resident_home.dart';

/// The second tab: what it shows depends on the account.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => switch (ref.watch(sessionProvider.select((s) => s.user?.role))) {
    null => const SignedOut(title: 'My home', body: 'Sign in to pay rent, report repairs and see your lease.', returnTo: '/home'),
    Role.resident => const ResidentHome(),
    Role.landlord || Role.manager => const WorkHome(),
    Role.technician => const JobsScreen(home: true),
    Role.business => const CompanyHome(),
    Role.other => const SignedOut(title: 'Use the website', body: 'Admin tools are on the JPTL website. The Market works here.', button: false),
  };
}

/// A tab's first view for someone without an account.
class SignedOut extends StatelessWidget {
  const SignedOut({super.key, required this.title, required this.body, this.returnTo, this.button = true});
  final String title, body;
  final String? returnTo;
  final bool button;

  @override
  Widget build(BuildContext context) => AnnotatedRegion(
    value: barsFor(context),
    child: Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(22, 12, 22, 24),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            TabTitle(title),
            const SizedBox(height: 10),
            Text(body, style: Type.body.copyWith(color: context.tone.body)),
            if (button) ...[
              const SizedBox(height: 24),
              Btn('Sign in', onTap: () => askSignIn(context, returnTo: returnTo)),
              const SizedBox(height: 10),
              Btn('Create account', kind: BtnKind.outline, onTap: () => context.push('/sign-up')),
            ],
          ]),
        ),
      ),
    ),
  );
}
