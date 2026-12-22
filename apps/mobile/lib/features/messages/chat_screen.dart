import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/files.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../repairs/tickets.dart';
import 'inbox.dart';

class Message {
  const Message({required this.id, required this.mine, required this.text, required this.at, this.sender = '', this.images = const [], this.files = const [], this.photo, this.failed});
  final String id, text, sender;
  final bool mine;
  final DateTime at;
  final List<String> images;
  final List<Json> files;

  /// Set while the message is still on this phone only.
  final XFile? photo;
  final String? failed;
  bool get pending => id.startsWith('new-');
}

class ChatScreen extends ConsumerStatefulWidget {
  const ChatScreen({super.key, required this.kind, required this.id, required this.title});
  final String kind, id, title;
  @override
  ConsumerState<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends ConsumerState<ChatScreen> {
  final _text = TextEditingController();
  late String _kind = widget.kind, _id = widget.id;
  List<Message>? _messages;
  List<Message> _pending = [];
  Json _info = Json.empty;
  bool _hasOlder = false, _loadingOlder = false, _canReply = true;
  String? _error;
  int _turn = 0, _sent = 0;
  Timer? _poll;
  StreamSubscription<void>? _live;
  Future<void> _queue = Future.value();

  Api get _api => ref.read(apiProvider);
  bool get _isNew => _kind == 'new';

  @override
  void initState() {
    super.initState();
    if (_isNew) {
      _messages = const [];
    } else {
      _load();
    }
    _live = ref.read(inboxChangesProvider).stream.listen((_) => _load());
    // Market chats have no live connection, so they are checked while open.
    if (_kind == 'market') _poll = Timer.periodic(const Duration(seconds: 10), (_) => _load());
  }

  @override
  void dispose() {
    _poll?.cancel();
    _live?.cancel();
    _text.dispose();
    super.dispose();
  }

  String get _path => switch (_kind) { 'market' => '/market/chats/$_id/messages', 'inquiry' => '/workspace/messages/inquiries/$_id', _ => '/workspace/messages/threads/$_id' };

  List<Message> _read(Json data) {
    final me = ref.read(sessionProvider).user?.id;
    return [
      for (final m in data.list('messages'))
        switch (_kind) {
          'market' => Message(id: m.id, mine: m.flag('isMine'), text: m.str('text'), at: m.date('createdAt') ?? DateTime.now(), sender: m.str('senderLabel'), images: [if (m.str('imageUrl').isNotEmpty) m.str('imageUrl')]),
          'inquiry' => Message(id: m.id, mine: m.flag('mine'), text: m.str('body'), at: m.date('createdAt') ?? DateTime.now(), sender: m.str('sender')),
          _ => Message(
            id: m.id, mine: m.obj('sender').id == me, text: m.str('body'), at: m.date('createdAt') ?? DateTime.now(),
            sender: data.list('participants').length > 2 || !data.list('participants').any((p) => p.id == me) ? '${m.obj('sender').str('firstName')} ${m.obj('sender').str('lastName')}'.trim() : '',
            images: [for (final a in m.list('attachments')) if (a.str('format') != 'pdf' && a.str('url').isNotEmpty) a.str('url')],
            files: [for (final a in m.list('attachments')) if (a.str('format') == 'pdf' && a.str('url').isNotEmpty) a],
          ),
        },
    ];
  }

  Future<void> _load() async {
    if (_isNew) return;
    final turn = ++_turn;
    try {
      final data = (await _api.get(_path)).obj('data');
      if (!mounted || turn != _turn) return; // a newer answer is on its way
      final fresh = _read(data), first = fresh.firstOrNull;
      final older = data.flag('hasMore') && first != null ? (_messages ?? const <Message>[]).where((m) => m.at.isBefore(first.at)).toList() : const <Message>[];
      setState(() {
        _hasOlder = older.isEmpty ? data.flag('hasMore') : _hasOlder;
        _messages = [...older, ...fresh];
        _info = data;
        _canReply = _kind == 'thread' ? data.flag('canReply') : !data.flag('closed');
        _error = null;
      });
      if (_kind == 'market' && data.obj('conversation').number('unreadCount') > 0) {
        await _api.post('/market/chats/$_id/read');
        ref.read(inboxProvider.notifier).reload();
      }
    } catch (error) {
      if (mounted && turn == _turn && _messages == null) setState(() => _error = errorText(error));
    }
  }

  Future<void> _older() async {
    if (_loadingOlder || !_hasOlder || _messages!.isEmpty) return;
    setState(() => _loadingOlder = true);
    try {
      final data = (await _api.get(_path, query: {'before': _messages!.first.at.toUtc().toIso8601String()})).obj('data');
      if (mounted) {
        setState(() {
          _messages = [..._read(data), ..._messages!];
          _hasOlder = data.flag('hasMore');
        });
      }
    } catch (error) {
      if (mounted) toast(context, errorText(error));
    } finally {
      if (mounted) setState(() => _loadingOlder = false);
    }
  }

  void _send(String text, {XFile? photo}) {
    if (text.trim().isEmpty && photo == null) return;
    final message = Message(id: 'new-${++_sent}', mine: true, text: text.trim(), at: DateTime.now(), photo: photo);
    setState(() => _pending = [..._pending, message]);
    // One at a time, so messages arrive in the order they were written.
    _queue = _queue.then((_) => _deliver(message));
  }

  Future<void> _deliver(Message message) async {
    try {
      if (_isNew) {
        final query = GoRouterState.of(context).uri.queryParameters;
        final thread = (await _api.post('/workspace/messages/threads', {'participantId': _id, 'propertyId': query['property'], 'unitId': query['unit']})).obj('data');
        _kind = 'thread';
        _id = thread.id;
      }
      final photo = message.photo;
      final (path, key, field) = switch (_kind) {
        'market' => ('/market/chats/$_id/messages', 'text', 'image'),
        'inquiry' => ('/workspace/messages/inquiries/$_id/messages', 'body', ''),
        _ => ('/workspace/messages/threads/$_id/messages', 'body', 'attachment'),
      };
      photo == null ? await _api.post(path, {key: message.text}) : await _api.upload(path, fields: {key: message.text}, field: field, files: [photo]);
      if (!mounted) return;
      await _load();
      if (mounted) setState(() => _pending = _pending.where((m) => m.id != message.id).toList());
      ref.read(inboxProvider.notifier).reload();
    } catch (error) {
      if (!mounted) return;
      setState(() => _pending = [
        for (final m in _pending) m.id == message.id ? Message(id: m.id, mine: true, text: m.text, at: m.at, photo: m.photo, failed: errorText(error)) : m,
      ]);
    }
  }

  void _retry(Message message) {
    setState(() => _pending = _pending.where((m) => m.id != message.id).toList());
    _send(message.text, photo: message.photo);
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tone, role = ref.watch(sessionProvider.select((s) => s.user?.role));
    final messages = _messages, all = [...?messages, ..._pending];
    // Only hosts may send photos in Market chats, and inquiries go out by email.
    final canSendPhoto = switch (_kind) { 'inquiry' => false, 'market' => role != Role.resident && _info.obj('conversation').str('contextType') != 'home', _ => true };
    return Scaffold(
      appBar: PageHead(widget.title.isEmpty ? 'Conversation' : widget.title, subtitle: _subtitle(), line: true),
      body: Column(children: [
        if (role == Role.resident && _kind != 'market') const _RepairBanner(),
        Expanded(
          child: _error != null
              ? Loaded(AsyncError<int>(ApiError(_error!), StackTrace.empty), builder: (_) => const SizedBox(), retry: () {
                  setState(() => _error = null);
                  _load();
                })
              : messages == null
              ? const Center(child: CircularProgressIndicator(strokeWidth: 3, semanticsLabel: 'Loading'))
              : ListView.builder(
                  reverse: true, keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: const EdgeInsets.fromLTRB(18, 24, 18, 16),
                  itemCount: all.length + 1,
                  itemBuilder: (context, reversed) {
                    if (reversed == all.length) {
                      if (all.isEmpty) return Padding(padding: const EdgeInsets.only(bottom: 40), child: Text('Say hello. ${widget.title.split(' ').first} will be notified.', textAlign: TextAlign.center, style: Type.small.copyWith(color: t.muted)));
                      return _hasOlder ? Center(child: LinkBtn(_loadingOlder ? 'Loading…' : 'Show earlier messages', onTap: _older)) : const SizedBox();
                    }
                    final index = all.length - 1 - reversed, message = all[index], before = index == 0 ? null : all[index - 1], after = index == all.length - 1 ? null : all[index + 1];
                    return _Bubble(
                      message, newDay: before == null || !DateUtils.isSameDay(before.at.toLocal(), message.at.toLocal()),
                      showTime: after == null || after.mine != message.mine || after.at.difference(message.at).inMinutes > 9 || message.failed != null,
                      onRetry: () => _retry(message),
                      onDiscard: () => setState(() => _pending = _pending.where((m) => m.id != message.id).toList()),
                    );
                  },
                ),
        ),
        if (messages != null) _canReply ? _Composer(controller: _text, onPhoto: canSendPhoto ? () async {
          final photo = await pickOnePhoto(context);
          if (photo != null) _send('', photo: photo);
        } : null, onSend: () {
          _send(_text.text);
          _text.clear();
        }) : SafeArea(top: false, child: Padding(padding: const EdgeInsets.all(18), child: Text('You can read this conversation but not reply.', style: Type.small.copyWith(color: t.muted)))),
      ]),
    );
  }

  String? _subtitle() {
    if (_kind == 'market') return _info.obj('conversation').obj('context').str('title');
    if (_kind == 'inquiry') return _info.str('unitName', 'Asking about a home');
    final item = (ref.watch(inboxProvider).value ?? const <InboxItem>[]).where((i) => i.kind == 'thread' && i.id == _id).firstOrNull;
    return item?.about;
  }
}

/// The visit that's coming up, above a resident's conversation with their building.
class _RepairBanner extends ConsumerWidget {
  const _RepairBanner();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ticket = (ref.watch(ticketsProvider).value ?? const <Ticket>[]).where((t) => t.open && t.eta.isNotEmpty).firstOrNull;
    if (ticket == null) return const SizedBox();
    final t = context.tone;
    return Padding(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 0),
      child: Material(
        color: t.soft, borderRadius: BorderRadius.circular(14), clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push('/repairs/${ticket.id}'),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(children: [
              AppIcon(Ic.wrench, color: t.link, size: 21),
              const SizedBox(width: 12),
              Expanded(child: Text('${ticket.title}: ${ticket.eta}', maxLines: 2, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: t.link, fontWeight: FontWeight.w500))),
              AppIcon(Ic.next, color: t.link, size: 18),
            ]),
          ),
        ),
      ),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble(this.message, {required this.newDay, required this.showTime, required this.onRetry, required this.onDiscard});
  final Message message;
  final bool newDay, showTime;
  final VoidCallback onRetry, onDiscard;

  @override
  Widget build(BuildContext context) {
    final t = context.tone, m = message, mine = m.mine;
    final now = DateTime.now(), at = m.at.toLocal();
    final day = DateUtils.isSameDay(at, now) ? 'Today' : DateUtils.isSameDay(at, now.subtract(const Duration(days: 1))) ? 'Yesterday' : DateFormat(at.year == now.year ? 'EEEE, MMMM d' : 'MMMM d, y').format(at);
    const round = Radius.circular(20), tight = Radius.circular(5);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (newDay) Padding(padding: const EdgeInsets.only(top: 8, bottom: 14), child: Text(day, textAlign: TextAlign.center, style: Type.tiny.copyWith(color: t.muted))),
      Align(
        alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.76),
          child: Column(crossAxisAlignment: mine ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
            if (m.sender.isNotEmpty && !mine) Padding(padding: const EdgeInsets.only(bottom: 4, left: 4), child: Text(m.sender, style: Type.tiny.copyWith(color: t.muted, fontWeight: FontWeight.w600))),
            if (m.photo != null) Padding(padding: const EdgeInsets.only(bottom: 4), child: PickedPhoto(m.photo!, width: 220, height: 220, radius: 18)),
            for (final url in m.images) Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: GestureDetector(
                onTap: () => Navigator.of(context, rootNavigator: true).push(MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => _FullPhoto(url))),
                child: Photo(url, width: 220, height: 220, radius: 18, label: 'Photo. Tap to see it larger'),
              ),
            ),
            for (final file in m.files) LinkBtn(file.str('name', 'Open file'), underline: true, onTap: () => launchUrl(Uri.parse(file.str('url')), mode: LaunchMode.externalApplication)),
            if (m.text.isNotEmpty)
              Opacity(
                opacity: m.pending && m.failed == null ? 0.65 : 1,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  decoration: BoxDecoration(
                    color: mine ? t.brand : t.sunk,
                    borderRadius: BorderRadius.only(topLeft: round, topRight: round, bottomLeft: mine ? round : tight, bottomRight: mine ? tight : round),
                  ),
                  child: Text(m.text, style: Type.body.copyWith(color: mine ? Tone.onBrand : t.ink)),
                ),
              ),
            if (m.failed != null) ...[
              const SizedBox(height: 4),
              Text(m.failed!, textAlign: TextAlign.right, style: Type.tiny.copyWith(color: t.danger)),
              Row(mainAxisSize: MainAxisSize.min, children: [LinkBtn('Send again', onTap: onRetry), const SizedBox(width: 18), LinkBtn('Delete', color: t.danger, onTap: onDiscard)]),
            ] else if (showTime) Padding(padding: const EdgeInsets.only(top: 4), child: Text(m.pending ? 'Sending' : clock(m.at), style: Type.tiny.copyWith(color: t.muted))),
          ]),
        ),
      ),
      SizedBox(height: showTime ? 16 : 5),
    ]);
  }
}

class _FullPhoto extends StatelessWidget {
  const _FullPhoto(this.url);
  final String url;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Colors.black,
    body: Stack(children: [
      Positioned.fill(child: InteractiveViewer(maxScale: 5, child: CachedNetworkImage(imageUrl: url, fit: BoxFit.contain))),
      Positioned(left: 14, top: MediaQuery.paddingOf(context).top + 8, child: IconBtn(Ic.close, label: 'Close', background: Colors.white, color: Tone.light.ink, onTap: () => Navigator.pop(context))),
    ]),
  );
}

class _Composer extends StatelessWidget {
  const _Composer({required this.controller, required this.onSend, this.onPhoto});
  final TextEditingController controller;
  final VoidCallback onSend;
  final VoidCallback? onPhoto;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    OutlineInputBorder edge(Color color) => OutlineInputBorder(borderRadius: BorderRadius.circular(23), borderSide: BorderSide(color: color));
    return Container(
      decoration: BoxDecoration(color: t.surface, border: Border(top: BorderSide(color: t.line))),
      child: Padding(
        padding: EdgeInsets.only(bottom: bottomGap(context, 12)),
        child: Padding(
          padding: EdgeInsets.fromLTRB(onPhoto == null ? 18 : 10, 12, 14, 0),
          child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            if (onPhoto != null) ...[IconBtn(Ic.camera, label: 'Add a photo', onTap: onPhoto), const SizedBox(width: 8)],
            Expanded(
              child: Semantics(
                label: 'Message',
                child: TextField(
                  controller: controller, minLines: 1, maxLines: 5, textCapitalization: TextCapitalization.sentences, style: Type.body.copyWith(color: t.ink),
                  decoration: InputDecoration(hintText: 'Message', isDense: true, contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 11), enabledBorder: edge(t.strong), focusedBorder: edge(t.link)),
                ),
              ),
            ),
            const SizedBox(width: 10),
            ListenableBuilder(
              listenable: controller,
              builder: (_, _) {
                final ready = controller.text.trim().isNotEmpty;
                return IconBtn(Ic.send, label: 'Send', background: ready ? t.brand : t.sunk, color: ready ? Tone.onBrand : t.muted, onTap: ready ? onSend : null);
              },
            ),
          ]),
        ),
      ),
    );
  }
}
