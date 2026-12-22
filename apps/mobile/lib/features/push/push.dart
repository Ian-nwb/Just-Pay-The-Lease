import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/config.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../router.dart';
import '../account/notifications_screen.dart';
import 'places.dart';

/// [unavailable] means this build has no Firebase keys, or the phone can't receive alerts.
enum PushState { unavailable, off, on }

/// Alerts on the phone: who gets them, and what happens when one arrives or is tapped.
class PushController extends Notifier<PushState> {
  static const _storage = FlutterSecureStorage();
  static const _askedKey = 'push_asked';
  static const _settings = MethodChannel('jptl/settings');

  FirebaseMessaging get _fcm => FirebaseMessaging.instance;
  Api get _api => ref.read(apiProvider);
  bool _ready = false;

  /// This phone's address at Firebase, and the sign-in the server has linked it to.
  String? _phone, _linked;
  String? _opened;
  Future<void>? _stopping;

  @override
  PushState build() => PushState.unavailable;

  /// Call once, after the first screen is up.
  Future<void> start() async {
    try {
      await Firebase.initializeApp(options: Config.firebase);
      _ready = true;
    } catch (_) {
      return; // No keys in this build: everything else works without alerts.
    }
    ref.read(sessionProvider.notifier).beforeSignOut = _forget;
    final watching = [
      _fcm.onRegistered.listen((phone) {
        if (phone != _phone) _linked = null;
        _phone = phone;
        unawaited(_tellServer());
      }, onError: (_) {}),
      FirebaseMessaging.onMessage.listen(_arrived),
      FirebaseMessaging.onMessageOpenedApp.listen(_open),
    ];
    final resume = AppLifecycleListener(onResume: () {
      ref.invalidate(notificationsProvider);
      unawaited(_sync());
    });
    ref.listen(sessionProvider, (before, now) {
      if (now.signedIn) unawaited(_sync());
      if ((before?.signedIn ?? false) && !now.signedIn) unawaited(_stop());
    });
    ref.onDispose(() {
      for (final item in watching) {
        item.cancel();
      }
      resume.dispose();
    });
    // The alert that opened the app comes first: registering can take a while on a slow connection.
    final opened = await _fcm.getInitialMessage();
    if (opened != null) _open(opened);
    await (ref.read(sessionProvider).signedIn ? _sync() : _stop());
  }

  /// Turns alerts on from the button in the app. Opens the phone's settings when it no longer asks.
  Future<void> turnOn() async {
    if (!_ready) return;
    await _fcm.requestPermission();
    await _sync();
    if (state != PushState.off) return;
    try {
      defaultTargetPlatform == TargetPlatform.iOS ? await launchUrl(Uri.parse('app-settings:')) : await _settings.invokeMethod<void>('notifications');
    } on PlatformException {
      // Nothing more the app can do; the row stays there.
    } on MissingPluginException {
      // Same.
    }
  }

  static bool _allowed(NotificationSettings s) => s.authorizationStatus == AuthorizationStatus.authorized || s.authorizationStatus == AuthorizationStatus.provisional;

  /// Makes the server send this person's alerts to this phone.
  Future<void> _sync() async {
    if (!_ready || !ref.read(sessionProvider).signedIn) return;
    try {
      var settings = await _fcm.getNotificationSettings();
      if (!_allowed(settings) && await _storage.read(key: _askedKey) == null) {
        await _storage.write(key: _askedKey, value: 'yes'); // The phone's own question, once.
        settings = await _fcm.requestPermission();
      }
      if (!ref.mounted) return;
      state = _allowed(settings) ? PushState.on : PushState.off;
      if (state == PushState.off) return;
      await _stopping; // Someone just signed out: let that finish first.
      _phone == null ? await _fcm.register() : await _tellServer();
    } catch (_) {
      // Offline, or no Google Play services. Tried again next time the app opens.
    }
  }

  /// Links this phone to the sign-in, once per sign-in.
  Future<void> _tellServer() async {
    final signIn = _api.token, phone = _phone;
    if (signIn == null || phone == null || _linked == signIn) return;
    try {
      await _api.post('/notifications/devices', {'fid': phone, 'platform': defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android'});
      _linked = signIn;
    } on ApiError {
      // Tried again next time the app opens.
    }
  }

  /// Before signing out, while the server still knows who this is.
  Future<void> _forget() async {
    if (_linked == null) return;
    try {
      await _api.post('/notifications/devices/remove', {'fid': _phone}).timeout(const Duration(seconds: 5));
    } catch (_) {
      // _stop ends them on this phone either way.
    }
  }

  Future<void> _stop() {
    _linked = _phone = null;
    return _stopping = _fcm.unregister().catchError((_) {}); // Offline: runs again the next time the app opens signed out.
  }

  static Json _about(RemoteMessage message) => Json(message.data);

  /// Arrived while the app is open.
  void _arrived(RemoteMessage message) {
    ref.invalidate(notificationsProvider);
    final router = ref.read(routerProvider), context = router.routerDelegate.navigatorKey.currentContext, title = message.notification?.title ?? '';
    if (context == null || title.isEmpty) return;
    final place = placeFor(ref.read(sessionProvider).user?.role, _about(message));
    if (place != null && router.state.uri.path == place) return; // Already looking at it.
    final body = message.notification?.body ?? '';
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: Text(body.isEmpty ? title : '$title\n$body', maxLines: 3, overflow: TextOverflow.ellipsis),
        action: SnackBarAction(label: 'Open', onPressed: () => _open(message)), persist: false,
      ));
  }

  void _open(RemoteMessage message) {
    final user = ref.read(sessionProvider).user, router = ref.read(routerProvider);
    if (user == null) return; // Sign-in is already on screen.
    // Android can report one tap twice when it had closed the app in the background.
    if (message.messageId != null && message.messageId == _opened) return;
    _opened = message.messageId;
    final place = placeFor(user.role, _about(message)) ?? '/notifications';
    if (router.state.uri.path != place) openPlace(router, place);
  }
}

final pushProvider = NotifierProvider<PushController, PushState>(PushController.new);
