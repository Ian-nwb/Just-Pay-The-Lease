import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/config.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'password_rules.dart';
import 'sign_in_screen.dart';

class SignUpScreen extends ConsumerStatefulWidget {
  const SignUpScreen({super.key});
  @override
  ConsumerState<SignUpScreen> createState() => _SignUpScreenState();
}

class _SignUpScreenState extends ConsumerState<SignUpScreen> {
  final _c = {for (final key in ['first', 'middle', 'last', 'email', 'phone', 'password', 'confirm']) key: TextEditingController()};
  Map<String, String> _errors = {};
  bool _agreed = false, _busy = false;
  String? _error;

  String _text(String key) => _c[key]!.text.trim();

  @override
  void dispose() {
    for (final controller in _c.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Map<String, String> _check() => {
    if (_text('first').isEmpty) 'first': 'Enter your first name.',
    if (_text('last').isEmpty) 'last': 'Enter your last name.',
    if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(_text('email'))) 'email': 'Enter an email address like name@example.com.',
    if (philippineMobile(_text('phone')) == null) 'phone': 'Enter a mobile number like 0917 123 4567.',
    if (!passwordIsStrong(_c['password']!.text)) 'password': 'Your password is missing something from the list.',
    if (_c['confirm']!.text != _c['password']!.text) 'confirm': 'The passwords don’t match.',
    if (!_agreed) 'agreed': 'Agree to the terms to create an account.',
  };

  Future<void> _submit() async {
    if (_busy) return;
    final errors = _check();
    setState(() {
      _errors = errors;
      _error = errors.isEmpty ? null : 'Check the marked fields above.';
    });
    if (errors.isNotEmpty) return;
    setState(() => _busy = true);
    try {
      await ref.read(sessionProvider.notifier).signUp(email: _text('email'), password: _c['password']!.text, details: {
        'firstName': _text('first'), 'middleName': _text('middle'), 'lastName': _text('last'), 'phone': philippineMobile(_text('phone')),
      });
      if (mounted) finishSignIn(context);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        if (error is ApiError && error.status == 409) {
          _errors = {'email': 'This email already has an account. Sign in instead.'};
        }
        _error = errorText(error);
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget field(String key, String label, {TextInputType? keyboard, List<String>? autofill, bool password = false, bool optional = false, String? hint}) => Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Field(
        label, controller: _c[key]!, error: _errors[key], keyboard: keyboard, autofill: autofill, password: password, optional: optional, hint: hint,
        capitals: keyboard == null && !password ? TextCapitalization.words : TextCapitalization.none,
        action: key == 'confirm' ? TextInputAction.done : TextInputAction.next,
        onChanged: (_) => setState(() => _errors = {..._errors}..remove(key)),
      ),
    );
    Widget link(String label, String path) => LinkBtn(label, onTap: () => launchUrl(Uri.parse('${Config.webUrl}$path'), mode: LaunchMode.inAppBrowserView));
    return AutofillGroup(
      child: SubPage(
        title: 'Create your account',
        error: _error, footer: Btn('Create account', busy: _busy, onTap: _submit),
        children: [
          field('first', 'First name', autofill: [AutofillHints.givenName]),
          field('middle', 'Middle name', optional: true, autofill: [AutofillHints.middleName]),
          field('last', 'Last name', autofill: [AutofillHints.familyName]),
          field('email', 'Email', keyboard: TextInputType.emailAddress, autofill: [AutofillHints.email]),
          field('phone', 'Mobile number', keyboard: TextInputType.phone, hint: '0917 123 4567', autofill: [AutofillHints.telephoneNumber]),
          field('password', 'Password', password: true, autofill: [AutofillHints.newPassword]),
          PasswordRules(_c['password']!.text),
          const SizedBox(height: 16),
          field('confirm', 'Confirm password', password: true, autofill: [AutofillHints.newPassword]),
          CheckRow(title: 'I agree to the terms and privacy policy', value: _agreed, onChanged: (value) => setState(() {
            _agreed = value;
            _errors = {..._errors}..remove('agreed');
          })),
          Wrap(spacing: 22, children: [link('Read the terms', '/terms'), link('Privacy policy', '/privacy')]),
          if (_errors['agreed'] != null) Text(_errors['agreed']!, style: Type.small.copyWith(color: context.tone.danger)),
          const SizedBox(height: 6),
          LinkBtn('I already have an account', onTap: () => context.canPop() ? context.pop() : context.go('/sign-in')),
        ],
      ),
    );
  }
}
