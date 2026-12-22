import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/json.dart';
import '../../core/session.dart';

const roleNames = {'landlord': 'Landlord', 'property_manager': 'Property manager', 'technician': 'Technician', 'tenant': 'Resident', 'staff': 'Property manager'};

/// One conversation: with people from the building ("thread"), about a Market listing ("market"),
/// or with someone asking about a home without an account ("inquiry").
class InboxItem {
  const InboxItem({required this.kind, required this.id, required this.title, required this.about, required this.preview, required this.unread, this.at, this.otherId = ''});
  final String kind, id, title, about, preview, otherId;
  final int unread;
  final DateTime? at;
  String get path => '/chat/$kind/$id?name=${Uri.encodeQueryComponent(title)}';

  static String _name(Json person) => '${person.str('firstName')} ${person.str('lastName')}'.trim();
  static String _role(Json person) => roleNames[person.str('role') == 'staff' ? person.str('staffType', 'property_manager') : person.str('role')] ?? '';

  static InboxItem thread(Json t, String me) {
    final others = t.list('participants').where((p) => p.id != me).toList(), last = t.obj('lastMessage');
    final names = others.map(_name).where((n) => n.isNotEmpty).join(' and ');
    return InboxItem(
      kind: 'thread', id: t.id, title: names.isEmpty ? 'Former user' : names, otherId: others.firstOrNull?.id ?? '',
      about: [if (others.length == 1) _role(others.first), t.obj('unit').str('label', t.obj('property').str('name'))].where((s) => s.isNotEmpty).join(', '),
      preview: last.isEmpty ? 'No messages yet' : '${last.flag('mine') ? 'You: ' : ''}${last.str('body', 'Sent a photo')}',
      unread: t.number('unread').toInt(), at: t.date('lastMessageAt'),
    );
  }

  static InboxItem market(Json c) => InboxItem(
    kind: 'market', id: c.id, title: c.obj('counterpart').str('name', 'JPTL member'), about: c.obj('context').str('title', 'Listing'),
    preview: c.str('lastMessagePreview', 'No messages yet'), unread: c.number('unreadCount').toInt(), at: c.date('lastMessageAt'),
  );

  static InboxItem inquiry(Json i) => InboxItem(
    kind: 'inquiry', id: i.id, title: i.str('name', 'Someone'), about: 'Asking about ${i.str('unitName')}${i.flag('closed') ? ', closed' : ''}',
    preview: '${i.obj('lastMessage').flag('mine') ? 'You: ' : ''}${i.obj('lastMessage').str('body')}', unread: i.number('unread').toInt(), at: i.date('lastMessageAt'),
  );
}

/// Fires when any conversation may have changed.
final inboxChangesProvider = Provider<StreamController<void>>((ref) {
  final changes = StreamController<void>.broadcast();
  ref.onDispose(changes.close);
  return changes;
});

/// Every conversation, newest first. Stays up to date through the server's live connection while the
/// app is open, with a slow re-check in case that connection drops without saying so.
class InboxController extends AsyncNotifier<List<InboxItem>> {
  @override
  Future<List<InboxItem>> build() async {
    if (ref.watch(userIdProvider) == null) return const [];
    final role = ref.read(sessionProvider).user!.role;
    if (role == Role.other) return const [];
    final live = _Live(ref.read(apiProvider), events: role != Role.business, onChange: () {
      ref.read(inboxChangesProvider).add(null);
      reload();
    });
    ref.onDispose(live.stop);
    return _load(role);
  }

  /// Fetches again without dropping the live connection.
  Future<void> reload() async {
    final role = ref.read(sessionProvider).user?.role;
    if (role == null) return;
    try {
      final items = await _load(role);
      if (ref.mounted && ref.read(sessionProvider).signedIn) state = AsyncData(items);
    } catch (_) {
      // Keep what is on screen; the next check tries again.
    }
  }

  Future<List<InboxItem>> _load(Role role) async {
    final api = ref.read(apiProvider), me = ref.read(sessionProvider).user!.id;
    Object? failure;
    Future<List<InboxItem>> part(Future<List<InboxItem>> Function() load) async {
      try {
        return await load();
      } catch (error) {
        failure = error;
        return const [];
      }
    }

    final host = role == Role.landlord || role == Role.manager;
    final parts = await Future.wait([
      if (role != Role.business) part(() async => [for (final t in (await api.get('/workspace/messages/threads')).list('data')) InboxItem.thread(t, me)]),
      if (role != Role.technician) part(() async => [for (final c in (await api.get('/market/chats')).obj('data').list('conversations')) InboxItem.market(c)]),
      if (host) part(() async => [for (final i in (await api.get('/workspace/messages/inquiries')).list('data')) InboxItem.inquiry(i)]),
    ]);
    final items = [for (final list in parts) ...list];
    if (items.isEmpty && failure != null) throw failure!;
    final never = DateTime.fromMillisecondsSinceEpoch(0);
    return items..sort((a, b) => (b.at ?? never).compareTo(a.at ?? never));
  }
}

class _Live {
  _Live(this._api, {required this.events, required this.onChange}) {
    _lifecycle = AppLifecycleListener(onHide: _close, onShow: () {
      onChange();
      _start();
    });
    _start();
  }
  final Api _api;
  final bool events;
  final VoidCallback onChange;
  late final AppLifecycleListener _lifecycle;
  StreamSubscription<Json>? _connection;
  Timer? _timer, _retry;
  int _wait = 2;

  /// Changes whenever the connection is closed, so a late answer to an old attempt is dropped.
  int _attempt = 0;

  void _start() {
    _close();
    _timer = Timer.periodic(const Duration(seconds: 60), (_) => onChange());
    if (events) _open(_attempt);
  }

  Future<void> _open(int attempt) async {
    try {
      final stream = await _api.events('/workspace/messages/stream');
      if (attempt != _attempt) return unawaited(stream.listen(null).cancel());
      _wait = 2;
      _connection = stream.listen((_) => onChange(), onError: (_) => _again(attempt), onDone: () => _again(attempt), cancelOnError: true);
    } catch (_) {
      _again(attempt);
    }
  }

  void _again(int attempt) {
    if (attempt != _attempt) return;
    _connection = null;
    _retry?.cancel();
    _retry = Timer(Duration(seconds: _wait), () => _open(attempt));
    _wait = (_wait * 2).clamp(2, 60);
  }

  void _close() {
    _attempt++;
    _retry?.cancel();
    _timer?.cancel();
    _connection?.cancel();
    _connection = null;
  }

  void stop() {
    _close();
    _lifecycle.dispose();
  }
}

final inboxProvider = AsyncNotifierProvider<InboxController, List<InboxItem>>(InboxController.new);
final unreadProvider = Provider<int>((ref) => (ref.watch(inboxProvider).value ?? const <InboxItem>[]).fold(0, (sum, item) => sum + item.unread));

/// People this account may write to.
final contactsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  ref.watch(userIdProvider);
  return (await ref.watch(apiProvider).get('/workspace/messages/contacts')).list('data');
});

String newChatPath(Json contact) => Uri(path: '/chat/new/${contact.id}', queryParameters: {'name': contact.str('name'), 'property': contact.str('propertyId'), if (contact.str('unitId').isNotEmpty) 'unit': contact.str('unitId')}).toString();
