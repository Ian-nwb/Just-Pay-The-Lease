import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/json.dart';
import '../../core/session.dart';

/// The lease, or null when there isn't one.
final leaseProvider = FutureProvider.autoDispose<Json?>((ref) async {
  ref.watch(userIdProvider);
  try {
    return (await ref.watch(apiProvider).get('/tenant/lease')).obj('data');
  } on ApiError catch (error) {
    if (error.status == 404) return null;
    rethrow;
  }
});

/// Papers about this person, and the building's rules for everyone.
final papersProvider = FutureProvider.autoDispose<({List<Json> mine, List<Json> building})>((ref) async {
  ref.watch(userIdProvider);
  final api = ref.watch(apiProvider);
  final (mine, building) = await (api.get('/tenant/documents'), api.get('/tenant/documents/policies')).wait;
  return (mine: mine.list('documents'), building: building.list('data'));
});

bool needsSignature(Json paper) => paper.obj('signaturePlacement').str('placedAt').isNotEmpty && paper.obj('signingRecord').str('signedAt').isEmpty;
