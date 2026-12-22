import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';

import 'api.dart';
import 'icons.dart';
import 'theme.dart';
import 'widgets.dart';

final _picker = ImagePicker();

/// One photo from the camera. Resized so it uploads quickly, still sharp enough to read a receipt.
Future<XFile?> takePhoto(BuildContext context) => _safely(context, () => _picker.pickImage(source: ImageSource.camera, maxWidth: 2000, maxHeight: 2000, imageQuality: 85));

Future<List<XFile>> choosePhotos(BuildContext context, {int most = 1}) async {
  if (most <= 1) {
    final one = await _safely(context, () => _picker.pickImage(source: ImageSource.gallery, maxWidth: 2000, maxHeight: 2000, imageQuality: 85));
    return [?one];
  }
  final many = await _safely(context, () => _picker.pickMultiImage(limit: most, maxWidth: 2000, maxHeight: 2000, imageQuality: 85));
  return (many ?? const []).take(most).toList();
}

Future<T?> _safely<T>(BuildContext context, Future<T?> Function() pick) async {
  try {
    return await pick();
  } on PlatformException catch (error) {
    if (context.mounted) {
      toast(context, error.code.contains('denied') ? 'JPTL isn’t allowed to use your ${error.code.contains('camera') ? 'camera' : 'photos'}. Turn it on in your phone’s settings.' : 'That didn’t open. Try again.');
    }
    return null;
  }
}

/// Asks where the photo comes from, then returns it.
Future<XFile?> pickOnePhoto(BuildContext context) async {
  final camera = await showSheet<bool>(context, title: 'Add a photo', builder: (sheet) => Column(children: [
    RowItem(leading: AppIcon(Ic.camera, color: sheet.tone.link), title: 'Take a photo', onTap: () => Navigator.pop(sheet, true)),
    RowItem(leading: AppIcon(Ic.upload, color: sheet.tone.link), title: 'Choose from your phone', last: true, onTap: () => Navigator.pop(sheet, false)),
  ]));
  if (camera == null || !context.mounted) return null;
  return camera ? takePhoto(context) : (await choosePhotos(context)).firstOrNull;
}

/// Shows a picked photo without going through the file system directly.
class PickedPhoto extends StatelessWidget {
  const PickedPhoto(this.file, {super.key, this.width, this.height, this.radius = 14, this.onRemove});
  final XFile file;
  final double? width, height;
  final double radius;
  final VoidCallback? onRemove;

  @override
  Widget build(BuildContext context) => Stack(children: [
    ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: Image.file(File(file.path), width: width, height: height, fit: BoxFit.cover, cacheWidth: 900, semanticLabel: 'Your photo', errorBuilder: (_, _, _) => Container(width: width, height: height, color: context.tone.sunk)),
    ),
    if (onRemove != null) Positioned(right: 6, top: 6, child: IconBtn(Ic.close, label: 'Remove photo', size: 18, background: Colors.white, color: Tone.light.ink, onTap: onRemove)),
  ]);
}

/// Downloads a private file with the person's sign-in and opens it in their PDF or photo app.
Future<void> openFile(BuildContext context, Api api, String path, String name) async {
  toast(context, 'Opening…');
  try {
    final bytes = await api.bytes(path);
    final file = File('${(await getTemporaryDirectory()).path}/${name.replaceAll(RegExp(r'[^A-Za-z0-9 ._-]'), '')}${_extension(bytes)}');
    await file.writeAsBytes(bytes, flush: true);
    final result = await OpenFilex.open(file.path);
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    if (result.type != ResultType.done) toast(context, 'You need an app that opens this kind of file.');
  } catch (error) {
    if (context.mounted) toast(context, errorText(error));
  }
}

String _extension(Uint8List b) => switch (b) {
  [0x25, 0x50, 0x44, 0x46, ...] => '.pdf',
  [0xFF, 0xD8, ...] => '.jpg',
  [0x89, 0x50, ...] => '.png',
  _ => '',
};
