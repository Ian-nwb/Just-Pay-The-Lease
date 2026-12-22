import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'sign_in_screen.dart';

/// Two-step sign-in.
class CodeScreen extends ConsumerStatefulWidget {
  const CodeScreen({super.key, required this.needed});
  final CodeNeeded needed;
  @override
  ConsumerState<CodeScreen> createState() => _CodeScreenState();
}

class _CodeScreenState extends ConsumerState<CodeScreen> {
  final _code = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    if (_code.text.trim().length < 6) {
      setState(() => _error = 'Enter the 6-digit code.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(sessionProvider.notifier).verifyCode(widget.needed.challenge, _code.text);
      if (mounted) finishSignIn(context);
    } catch (error) {
      if (mounted) setState(() => _error = errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resend() async {
    try {
      await ref.read(sessionProvider.notifier).resendCode(widget.needed.challenge);
      if (mounted) toast(context, 'A new code is on its way.');
    } catch (error) {
      if (mounted) toast(context, errorText(error));
    }
  }

  @override
  Widget build(BuildContext context) => SubPage(
    title: 'Enter your code',
    footer: Btn('Sign in', busy: _busy, onTap: _submit),
    children: [
      Text(widget.needed.byEmail ? 'We emailed you a 6-digit code.' : 'Open your authenticator app and enter the 6-digit code for JPTL. A recovery code works too.', style: Type.body.copyWith(color: context.tone.body)),
      const SizedBox(height: 18),
      Field('Code', controller: _code, error: _error, autofocus: true, keyboard: widget.needed.byEmail ? TextInputType.number : TextInputType.visiblePassword, autofill: const [AutofillHints.oneTimeCode], maxLength: 20, action: TextInputAction.done,
        formatters: [FilteringTextInputFormatter.deny(RegExp(r'\s'))], onSubmitted: (_) => _submit()),
      if (widget.needed.byEmail) ...[const SizedBox(height: 8), LinkBtn('Send a new code', onTap: _resend)],
    ],
  );
}
