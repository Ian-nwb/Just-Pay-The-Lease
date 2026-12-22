import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';

class ForgotScreen extends ConsumerStatefulWidget {
  const ForgotScreen({super.key});
  @override
  ConsumerState<ForgotScreen> createState() => _ForgotScreenState();
}

class _ForgotScreenState extends ConsumerState<ForgotScreen> {
  final _email = TextEditingController();
  bool _busy = false;
  String? _error, _sentTo;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final email = _email.text.trim();
    if (!email.contains('@')) {
      setState(() => _error = 'Enter the email you sign in with.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(apiProvider).post('/auth/forgot-password', {'email': email});
      if (mounted) setState(() => _sentTo = email);
    } catch (error) {
      if (mounted) setState(() => _error = errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final body = Type.body.copyWith(color: context.tone.body);
    if (_sentTo != null) {
      return SubPage(title: 'Check your email', footer: Btn('Back to sign in', onTap: () => context.canPop() ? context.pop() : context.go('/sign-in')), children: [
        Text('If $_sentTo has a JPTL account, a link to choose a new password is on its way. It can take a few minutes, and it may land in spam.', style: body),
      ]);
    }
    return SubPage(title: 'Forgot password', footer: Btn('Send the link', busy: _busy, onTap: _submit), children: [
      Text('We’ll email you a link to choose a new password.', style: body),
      const SizedBox(height: 18),
      Field('Email', controller: _email, keyboard: TextInputType.emailAddress, autofill: const [AutofillHints.email], error: _error, autofocus: true, action: TextInputAction.send, onSubmitted: (_) => _submit()),
    ]);
  }
}
