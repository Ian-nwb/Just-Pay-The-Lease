import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/icons.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../auth/sign_in_screen.dart';
import 'listing.dart';

class SaveButton extends ConsumerWidget {
  const SaveButton(this.listing, {super.key, this.plain = false});
  final Listing listing;

  /// Without the white circle, for places where it isn't on a photo.
  final bool plain;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedKeysProvider.select((keys) => keys.contains(listing.key)));
    return IconBtn(
      Ic.save, size: 21, filled: saved, label: saved ? 'Remove from saved' : 'Save',
      background: plain ? null : Colors.white,
      color: plain ? (saved ? context.tone.link : context.tone.muted) : (saved ? Tone.indigo : Tone.light.ink),
      onTap: () async {
        if (!ref.read(sessionProvider).signedIn) return askSignIn(context, returnTo: '/listing/${listing.kind.name}/${listing.id}');
        try {
          await ref.read(savedProvider.notifier).toggle(listing.kind, listing.id, title: listing.title);
        } catch (error) {
          if (context.mounted) toast(context, errorText(error));
        }
      },
    );
  }
}
