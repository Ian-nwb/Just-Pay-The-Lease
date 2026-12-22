import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/json.dart';
import '../../core/session.dart';

final dashProvider = FutureProvider.autoDispose<Json>((ref) async {
  ref.watch(userIdProvider);
  return (await ref.watch(apiProvider).get('/tenant/dash')).obj('data');
});

final announcementsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  ref.watch(userIdProvider);
  return (await ref.watch(apiProvider).get('/tenant/announcements')).list('announcements');
});
