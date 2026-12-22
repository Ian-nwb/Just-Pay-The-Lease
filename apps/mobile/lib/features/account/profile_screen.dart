import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});
  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  late final AppUser _user = ref.read(sessionProvider).user!;
  late final _c = {
    'firstName': _user.firstName, 'middleName': _user.json.str('middleName'), 'lastName': _user.lastName, 'phone': _user.phone,
    'name': _user.json.obj('emergencyContact').str('name'), 'relationship': _user.json.obj('emergencyContact').str('relationship'), 'emergencyPhone': _user.json.obj('emergencyContact').str('phone'),
  }.map((key, value) => MapEntry(key, TextEditingController(text: value)));
  bool _busy = false;
  String? _error;

  String _text(String key) => _c[key]!.text.trim();

  @override
  void dispose() {
    for (final controller in _c.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_text('firstName').isEmpty || _text('lastName').isEmpty) return setState(() => _error = 'Enter your first and last name.');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(sessionProvider.notifier).updateProfile({
        for (final key in ['firstName', 'middleName', 'lastName', 'phone']) key: _text(key),
        if (_user.role == Role.resident) 'emergencyContact': {'name': _text('name'), 'relationship': _text('relationship'), 'phone': _text('emergencyPhone')},
      });
      if (!mounted) return;
      toast(context, 'Details saved.');
      context.pop();
    } catch (error) {
      if (mounted) setState(() => _error = errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget field(String key, String label, {bool phone = false, bool optional = false}) => Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Field(label, controller: _c[key]!, optional: optional, keyboard: phone ? TextInputType.phone : null, capitals: phone ? TextCapitalization.none : TextCapitalization.words, maxLength: phone ? 30 : 80, action: TextInputAction.next),
    );
    return SubPage(title: 'Your details', error: _error, footer: Btn('Save', busy: _busy, onTap: _save), children: [
      field('firstName', 'First name'),
      field('middleName', 'Middle name', optional: true),
      field('lastName', 'Last name'),
      field('phone', 'Mobile number', phone: true),
      Text('You sign in with ${_user.email}.', style: Type.small.copyWith(color: context.tone.muted)),
      if (_user.role == Role.resident) ...[
        const SectionTitle('Who to call in an emergency'),
        field('name', 'Their name', optional: true),
        field('relationship', 'Who they are to you', optional: true),
        field('emergencyPhone', 'Their number', phone: true, optional: true),
      ],
    ]);
  }
}
