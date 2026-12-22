import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/icons.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';

String? _returnTo;

/// Opens sign-in, then comes back to [returnTo] once signed in.
void askSignIn(BuildContext context, {String? returnTo}) {
  _returnTo = returnTo;
  context.push('/sign-in');
}

/// Goes to what the person was doing, or to their home.
void finishSignIn(BuildContext context) {
  TextInput.finishAutofillContext();
  final router = GoRouter.of(context), target = _returnTo;
  _returnTo = null;
  if (target != null && target.startsWith('/listing/')) {
    router.go('/explore');
    router.push(target);
  } else {
    router.go(target ?? '/home');
  }
}

class SignInScreen extends ConsumerStatefulWidget {
  const SignInScreen({super.key});
  @override
  ConsumerState<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends ConsumerState<SignInScreen> {
  final _email = TextEditingController(), _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    if (_email.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = 'Enter your email and password.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final needed = await ref.read(sessionProvider.notifier).signIn(_email.text, _password.text);
      if (!mounted) return;
      needed == null ? finishSignIn(context) : context.push('/code', extra: needed);
    } catch (error) {
      if (mounted) setState(() => _error = errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tone, screen = MediaQuery.sizeOf(context);
    final photoHeight = (screen.height * 0.39).clamp(170.0, 420.0);
    return AnnotatedRegion(
      value: barsFor(context, onDark: true),
      child: Scaffold(
        body: SingleChildScrollView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          child: Stack(children: [
            Image.asset('assets/images/property-1.jpg', height: photoHeight, width: double.infinity, fit: BoxFit.cover, excludeFromSemantics: true),
            Container(
              margin: EdgeInsets.only(top: photoHeight - 34),
              padding: EdgeInsets.fromLTRB(22, 30, 22, 16 + MediaQuery.paddingOf(context).bottom),
              constraints: BoxConstraints(minHeight: screen.height - photoHeight + 34),
              decoration: BoxDecoration(color: t.app, borderRadius: const BorderRadius.vertical(top: Radius.circular(26))),
              child: AutofillGroup(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Semantics(header: true, child: Text('Sign in to JPTL', style: Type.display.copyWith(color: t.ink))),
                  const SizedBox(height: 18),
                  Field('Email', controller: _email, keyboard: TextInputType.emailAddress, autofill: const [AutofillHints.username, AutofillHints.email], action: TextInputAction.next),
                  const SizedBox(height: 18),
                  Field('Password', controller: _password, password: true, autofill: const [AutofillHints.password], action: TextInputAction.done, onSubmitted: (_) => _submit()),
                  if (_error != null) ...[const SizedBox(height: 14), Notice(_error!)],
                  const SizedBox(height: 18),
                  Btn('Sign in', busy: _busy, onTap: _submit),
                  const SizedBox(height: 10),
                  Wrap(alignment: WrapAlignment.spaceBetween, spacing: 20, children: [
                    LinkBtn('Forgot password', onTap: () => context.push('/forgot')),
                    SizedBox(width: MediaQuery.textScalerOf(context).scale(1) > 1.2 ? 0 : (screen.width - 44 - 260).clamp(0, 400)),
                    LinkBtn('Create account', onTap: () => context.push('/sign-up')),
                  ]),
                  const SizedBox(height: 8),
                  Center(child: LinkBtn('Look around without an account', underline: true, color: t.body, onTap: () {
                    _returnTo = null;
                    context.go('/explore');
                  })),
                ]),
              ),
            ),
            if (context.canPop()) Positioned(left: 18, top: MediaQuery.paddingOf(context).top + 8, child: IconBtn(Ic.back, label: 'Back', background: Colors.white, color: Tone.light.ink, onTap: context.pop)),
          ]),
        ),
      ),
    );
  }
}
