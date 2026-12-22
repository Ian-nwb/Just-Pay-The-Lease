import 'package:flutter/material.dart';

import '../../core/icons.dart';
import '../../core/theme.dart';

final _rules = <String, bool Function(String)>{
  'At least 8 characters': (p) => p.length >= 8,
  'A number': (p) => p.contains(RegExp('[0-9]')),
};

bool passwordIsStrong(String password) => _rules.values.every((rule) => rule(password));

/// "0917 123 4567", "917…" or "+63 917…" as "+63 9171234567", or null when it isn't a mobile number.
String? philippineMobile(String text) {
  var digits = text.replaceAll(RegExp(r'\D'), '');
  if (digits.startsWith('63') && digits.length == 12) digits = digits.substring(2);
  if (digits.startsWith('0')) digits = digits.substring(1);
  return RegExp(r'^9\d{9}$').hasMatch(digits) ? '+63 $digits' : null;
}

/// Ticks off each rule while the password is being typed.
class PasswordRules extends StatelessWidget {
  const PasswordRules(this.password, {super.key});
  final String password;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return Wrap(spacing: 16, runSpacing: 4, children: [
      for (final MapEntry(:key, :value) in _rules.entries)
        Semantics(
          label: '$key, ${value(password) ? 'done' : 'still needed'}', excludeSemantics: true,
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            value(password) ? AppIcon(Ic.check, color: t.ok, size: 17, weight: 2.6) : SizedBox.square(dimension: 17, child: Center(child: Container(width: 5, height: 5, decoration: BoxDecoration(color: t.muted, shape: BoxShape.circle)))),
            const SizedBox(width: 5),
            Text(key, style: Type.tiny.copyWith(fontSize: 14, color: value(password) ? t.ok : t.muted)),
          ]),
        ),
    ]);
  }
}
