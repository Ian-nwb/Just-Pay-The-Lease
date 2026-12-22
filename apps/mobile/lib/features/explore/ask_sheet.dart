import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../messages/inbox.dart';
import 'listing.dart';

/// Writes to a listing's owner. The chat only starts once there is something to say.
Future<void> openAsk(BuildContext context, WidgetRef ref, Listing listing) async {
  final chatId = await showSheet<String>(context, title: 'Message ${listing.hostName}', builder: (_) => _Ask(listing));
  if (chatId == null || !context.mounted) return;
  ref.read(inboxProvider.notifier).reload();
  context.push('/chat/market/$chatId?name=${Uri.encodeQueryComponent(listing.hostName)}');
}

class _Ask extends ConsumerStatefulWidget {
  const _Ask(this.listing);
  final Listing listing;
  @override
  ConsumerState<_Ask> createState() => _AskState();
}

class _AskState extends ConsumerState<_Ask> {
  late final _text = TextEditingController(text: 'Hi! Is “${widget.listing.title}” still available?');
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_text.text.trim().isEmpty) return setState(() => _error = 'Write a message first.');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = (await ref.read(apiProvider).post('/market/chats', {'${widget.listing.kind.name}Id': widget.listing.id, 'initialMessage': _text.text.trim()})).obj('data');
      if (mounted) Navigator.pop(context, data.obj('conversation').id);
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = errorText(error);
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Text('About ${widget.listing.title}', style: Type.small.copyWith(color: context.tone.body)),
    const SizedBox(height: 16),
    Field('Your message', controller: _text, lines: 4, maxLength: 2000, error: _error, capitals: TextCapitalization.sentences),
    const SizedBox(height: 18),
    Btn('Send message', busy: _busy, onTap: _send),
  ]);
}
