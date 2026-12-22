import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';

const repairTypes = {'Plumbing': 'Plumbing', 'HVAC': 'Aircon', 'Electrical': 'Electrical', 'Appliance': 'Appliance', 'General': 'Locks', 'Pest': 'Pests', 'Structural': 'Walls or ceiling', 'Other': 'Other'};

class Ticket {
  const Ticket(this.json);
  final Json json;

  String get id => json.id;
  String get title => json.str('title', 'Repair');
  String get status => json.str('status');
  bool get open => const ['submitted', 'acknowledged', 'in_progress'].contains(status);
  Json get technician => json.obj('assignedTechnician');
  String get technicianName => technician.str('name');

  int get step => switch (status) { 'submitted' => 1, 'acknowledged' => 2, 'in_progress' => 3, 'resolved' || 'closed' => 4, _ => 0 };
  String get statusLabel => labelOf(status);
  static String labelOf(String status) => switch (status) {
    'submitted' => 'Sent', 'acknowledged' => 'Seen', 'in_progress' => 'In progress', 'resolved' => 'Fixed', 'closed' => 'Closed', 'rejected' => 'Turned down', 'cancelled' => 'Cancelled', _ => status,
  };
  Mood get mood => switch (status) { 'resolved' || 'closed' => Mood.good, 'rejected' => Mood.bad, 'cancelled' => Mood.plain, 'submitted' => Mood.wait, _ => Mood.plain };

  /// When the technician comes. Landlords type this freely, so "Today, 3 PM" is dropped once that day has passed.
  String get eta {
    final text = technician.str('eta'), words = text.toLowerCase();
    final set = json.list('statusHistory').where((e) => e.str('status') == 'in_progress').lastOrNull?.date('timestamp');
    if (set == null) return text;
    final days = DateUtils.dateOnly(calendarDay(DateTime.now())).difference(DateUtils.dateOnly(calendarDay(set))).inDays;
    final passed = words.contains('tomorrow') ? days > 1 : RegExp(r'\b(today|tonight|this (morning|afternoon|evening))\b').hasMatch(words) && days > 0;
    return passed ? '' : text;
  }

  /// What happens next, in one line.
  String get sentence {
    final first = technicianName.split(' ').first, eta = this.eta;
    return switch (status) {
      'submitted' => 'Your landlord hasn’t seen this yet.',
      'acknowledged' => first.isEmpty ? 'Your landlord has seen it and will send someone.' : '$first will fix this.',
      'in_progress' when eta.isNotEmpty => '$first arrives ${eta.toLowerCase().startsWith('today, ') ? 'today around ${eta.substring(7)}' : eta}.',
      'in_progress' => first.isEmpty ? 'Someone is working on it.' : '$first is working on it.',
      'resolved' || 'closed' => first.isEmpty ? 'This was fixed.' : 'Fixed by $first.',
      'rejected' => 'Your landlord turned this down.',
      _ => 'You cancelled this.',
    };
  }
}

final ticketsProvider = FutureProvider.autoDispose<List<Ticket>>((ref) async {
  ref.watch(userIdProvider);
  return [for (final item in (await ref.watch(apiProvider).get('/tenant/tickets')).list('data')) Ticket(item)];
});

/// Sent, seen, in progress, fixed.
class RepairSteps extends StatelessWidget {
  const RepairSteps(this.step, {super.key});
  final int step;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Step $step of 4',
    child: Row(children: [
      for (var i = 0; i < 4; i++) ...[
        if (i > 0) const SizedBox(width: 5),
        Expanded(child: Container(height: 5, decoration: BoxDecoration(color: i < step ? context.tone.link : context.tone.line, borderRadius: BorderRadius.circular(3)))),
      ],
    ]),
  );
}
