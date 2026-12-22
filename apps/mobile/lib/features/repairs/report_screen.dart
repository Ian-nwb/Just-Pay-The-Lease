import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api.dart';
import '../../core/files.dart';
import '../../core/icons.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../home/resident.dart';
import 'tickets.dart';

/// The first sentence, short enough for a title.
String titleFrom(String text) {
  final first = text.trim().split(RegExp(r'[.!?\n]')).firstWhere((part) => part.trim().isNotEmpty, orElse: () => text).trim();
  if (first.length <= 60) return first;
  final cut = first.substring(0, 60), space = cut.lastIndexOf(' ');
  return '${space > 20 ? cut.substring(0, space) : cut}…';
}

class ReportScreen extends ConsumerStatefulWidget {
  const ReportScreen({super.key});
  @override
  ConsumerState<ReportScreen> createState() => _ReportScreenState();
}

class _ReportScreenState extends ConsumerState<ReportScreen> {
  static const _most = 5;
  final _what = TextEditingController();
  List<XFile> _photos = [];
  List<String>? _uploaded;
  String? _type, _error;
  bool _canEnter = true, _urgent = false, _busy = false;

  @override
  void dispose() {
    _what.dispose();
    super.dispose();
  }

  void _setPhotos(List<XFile> photos) => setState(() {
    _photos = photos.take(_most).toList();
    _uploaded = null;
  });

  Future<void> _take() async {
    final photo = await takePhoto(context);
    if (photo != null) _setPhotos([..._photos, photo]);
  }

  Future<void> _choose() async => _setPhotos([..._photos, ...await choosePhotos(context, most: _most - _photos.length)]);

  Future<void> _send() async {
    final what = _what.text.trim();
    final problem = _type == null ? 'Choose what needs fixing.' : what.isEmpty ? 'Tell us what’s happening.' : null;
    if (problem != null) return setState(() => _error = problem);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final api = ref.read(apiProvider);
      // Kept, so trying again after a failure doesn't upload the photos twice.
      if (_photos.isNotEmpty) _uploaded ??= (await api.upload('/tenant/tickets/upload-photos', field: 'photos', files: _photos)).strings('photoUrls');
      await api.post('/tenant/tickets', {
        'title': titleFrom(what), 'description': what, 'category': _type, 'priority': _urgent ? 'emergency' : 'medium',
        'photoUrls': _uploaded ?? const <String>[], 'accessPreference': _canEnter ? 'ok_if_not_home' : 'must_be_present', 'accessNote': '',
      });
      HapticFeedback.mediumImpact();
      ref.invalidate(ticketsProvider);
      ref.invalidate(dashProvider);
      if (!mounted) return;
      toast(context, 'Report sent. We’ll tell you when your landlord sees it.');
      context.canPop() ? context.pop() : context.go('/home');
    } catch (error) {
      if (mounted) setState(() => _error = errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => SubPage(
    title: 'Report a repair',
    error: _error, footer: Btn('Send report', busy: _busy, onTap: _send),
    children: [
      if (_photos.isEmpty) _PhotoButtons(onTake: _take, onChoose: _choose) else SizedBox(
        height: 148,
        child: ListView(scrollDirection: Axis.horizontal, children: [
          for (final photo in _photos) Padding(padding: const EdgeInsets.only(right: 10), child: PickedPhoto(photo, width: 148, height: 148, radius: 18, onRemove: () => _setPhotos([..._photos]..remove(photo)))),
          if (_photos.length < _most) SizedBox(width: 190, child: _PhotoButtons(onTake: _take, onChoose: _choose, small: true)),
        ]),
      ),
      const SectionTitle('What needs fixing?', top: 22),
      Chips(options: repairTypes, selected: _type, onSelect: (value) => setState(() {
        _type = value;
        _error = null;
      })),
      const SizedBox(height: 22),
      Field('What’s happening?', bigLabel: true, controller: _what, lines: 4, maxLength: 2000, hint: 'The bedroom aircon only blows warm air since last night.', capitals: TextCapitalization.sentences),
      const SizedBox(height: 18),
      CheckRow(title: 'Okay to enter if I’m out', subtitle: _canEnter ? 'The technician can go in without you' : 'You’ll need to be home', value: _canEnter, onChanged: (value) => setState(() => _canEnter = value)),
      CheckRow(title: 'It’s an emergency', subtitle: 'Flooding, no power, or someone could get hurt', value: _urgent, onChanged: (value) => setState(() => _urgent = value)),
    ],
  );
}

class _PhotoButtons extends StatelessWidget {
  const _PhotoButtons({required this.onTake, required this.onChoose, this.small = false});
  final VoidCallback onTake, onChoose;
  final bool small;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    Widget button(Ic icon, String label, VoidCallback onTap, {required bool main}) => Material(
      color: main ? t.soft : t.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: main ? BorderSide.none : BorderSide(color: t.strong)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            AppIcon(icon, color: main ? t.link : t.ink, size: main && !small ? 34 : 24),
            const SizedBox(height: 10),
            Text(label, textAlign: TextAlign.center, style: Type.small.copyWith(color: main ? t.link : t.ink, fontWeight: main ? FontWeight.w600 : FontWeight.w500)),
          ]),
        ),
      ),
    );
    return SizedBox(
      height: 148,
      child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Expanded(flex: small ? 1 : 2, child: button(Ic.camera, small ? 'Take' : 'Take a photo', onTake, main: true)),
        const SizedBox(width: 10),
        Expanded(child: button(Ic.upload, small ? 'Choose' : 'From phone', onChoose, main: false)),
      ]),
    );
  }
}
