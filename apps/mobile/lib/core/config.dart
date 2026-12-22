import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

/// Where the app finds the server. Set both when building:
///   --dart-define=API_URL=https://…/api --dart-define=WEB_URL=https://…
/// Without them, a debug build uses the server on this computer (10.0.2.2 is how the Android
/// emulator reaches it; a real phone needs the computer's own address).
abstract final class Config {
  static const _api = String.fromEnvironment('API_URL');
  static const _web = String.fromEnvironment('WEB_URL');

  static const _iosApiKey = String.fromEnvironment('FIREBASE_IOS_API_KEY'), _iosAppId = String.fromEnvironment('FIREBASE_IOS_APP_ID');
  static const _senderId = String.fromEnvironment('FIREBASE_SENDER_ID'), _projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');

  /// Keys for phone alerts on iPhone. Android reads its own from android/app/google-services.json, so this is null there.
  static FirebaseOptions? get firebase => defaultTargetPlatform == TargetPlatform.iOS && _iosAppId.isNotEmpty
      ? const FirebaseOptions(apiKey: _iosApiKey, appId: _iosAppId, messagingSenderId: _senderId, projectId: _projectId)
      : null;

  static String get _devHost =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android ? '10.0.2.2' : 'localhost';

  static final String apiUrl = _resolve(_api, 'API_URL', 'http://$_devHost:8000/api');
  static final String webUrl = _resolve(_web, 'WEB_URL', 'http://$_devHost:5173');

  static String _resolve(String given, String name, String development) {
    if (given.isEmpty) {
      if (kReleaseMode) throw StateError('Build with --dart-define=$name=https://…');
      return development;
    }
    if (kReleaseMode && !given.startsWith('https://')) throw StateError('$name must use https in a release build.');
    return given.endsWith('/') ? given.substring(0, given.length - 1) : given;
  }
}
