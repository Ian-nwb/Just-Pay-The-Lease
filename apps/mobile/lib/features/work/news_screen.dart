import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'work.dart';

const _kinds = {'General': 'News', 'Maintenance': 'Maintenance', 'Policy': 'Rules'};

/// Tells everyone in a building, or in all of them, about something.
class NewsScreen extends ConsumerStatefulWidget {
  const NewsScreen({super.key});
  @override
  ConsumerState<NewsScreen> createState() => _NewsScreenState();
}

class _NewsScreenState extends ConsumerState<NewsScreen> {
  final _title = TextEditingController(), _text = TextEditingController();
  String _kind = _kinds.keys.first;
  String? _building, _error;
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    _text.dispose();
    super.dispose();
  }

  Future<void> _post(String? building) async {
    final problem = building == null ? 'Choose a building.' : _title.text.trim().isEmpty || _text.text.trim().isEmpty ? 'Write a title and the news.' : null;
    if (problem != null) return setState(() => _error = problem);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(apiProvider).post('/landlord/announcements', {'title': _title.text.trim(), 'content': _text.text.trim(), 'category': _kind, 'isPinned': false, if (building!.isNotEmpty) 'propertyId': building});
      if (!mounted) return;
      toast(context, 'Posted. Residents have been told.');
      context.pop();
    } catch (error) {
      if (mounted) setState(() => _error = errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final landlord = ref.watch(sessionProvider).user?.role == Role.landlord, value = ref.watch(buildingsProvider);
    if (!value.hasValue) return Scaffold(appBar: const PageHead('Post building news'), body: Loaded(value, retry: () => ref.invalidate(buildingsProvider), builder: (_) => const SizedBox()));
    final buildings = value.requireValue;
    final options = {if (landlord) '': 'All buildings', for (final Json b in buildings) b.id: b.str('name')};
    // One building: nothing to choose.
    final building = _building ?? (landlord ? '' : options.length == 1 ? options.keys.first : null);
    return SubPage(title: 'Post building news', error: _error, footer: Btn('Post', busy: _busy, onTap: () => _post(building)), children: [
      Text('Who is it for?', style: Type.section.copyWith(color: context.tone.ink)),
      const SizedBox(height: 10),
      Chips(options: options, selected: building, onSelect: (id) => setState(() => _building = id)),
      const SizedBox(height: 20),
      Field('Title', controller: _title, hint: 'Water off on Saturday morning', maxLength: 140, capitals: TextCapitalization.sentences),
      const SizedBox(height: 16),
      Field('News', controller: _text, lines: 5, maxLength: 3000, capitals: TextCapitalization.sentences),
      const SizedBox(height: 16),
      Chips(options: _kinds, selected: _kind, onSelect: (kind) => setState(() => _kind = kind)),
    ]);
  }
}
