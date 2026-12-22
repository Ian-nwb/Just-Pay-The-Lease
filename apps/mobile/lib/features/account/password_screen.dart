import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/session.dart';
import '../../core/widgets.dart';
import '../auth/password_rules.dart';

class PasswordScreen extends ConsumerStatefulWidget {
  const PasswordScreen({super.key});
  @override
  ConsumerState<PasswordScreen> createState() => _PasswordScreenState();
}

class _PasswordScreenState extends ConsumerState<PasswordScreen> {
  final _now = TextEditingController(), _next = TextEditingController(), _again = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final controller in [_now, _next, _again]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final problem = _now.text.isEmpty ? 'Enter the password you use now.'
        : !passwordIsStrong(_next.text) ? 'Your new password needs at least 8 characters and a number.'
        : _next.text != _again.text ? 'The new passwords don’t match.'
        : null;
    if (problem != null) return setState(() => _error = problem);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final code = await ref.read(sessionProvider.notifier).changePassword(_now.text, _next.text);
      if (!mounted) return;
      toast(context, 'Password changed.');
      code == null ? context.pop() : context.pushReplacement('/code', extra: code);
    } catch (error) {
      if (mounted) setState(() => _error = errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => SubPage(title: 'Change password', error: _error, footer: Btn('Change password', busy: _busy, onTap: _save), children: [
    Field('Current password', controller: _now, password: true, autofill: const [AutofillHints.password], action: TextInputAction.next),
    const SizedBox(height: 16),
    Field('New password', controller: _next, password: true, autofill: const [AutofillHints.newPassword], action: TextInputAction.next, onChanged: (_) => setState(() {})),
    const SizedBox(height: 8),
    PasswordRules(_next.text),
    const SizedBox(height: 16),
    Field('Confirm new password', controller: _again, password: true, autofill: const [AutofillHints.newPassword], action: TextInputAction.done, onSubmitted: (_) => _save()),
  ]);
}
