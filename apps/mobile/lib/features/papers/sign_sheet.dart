import 'dart:convert';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/json.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../company/company.dart';
import 'papers.dart';

Future<void> openSign(BuildContext context, WidgetRef ref, Json paper, {required VoidCallback openFirst, bool company = false}) async {
  if (await showSheet<bool>(context, title: 'Sign ${paper.str('name', 'this paper')}', builder: (_) => _Sign(paper, openFirst, company)) != true) return;
  ref.invalidate(company ? companyProvider : papersProvider);
  if (context.mounted) toast(context, 'Signed. Your ${company ? 'land owner' : 'landlord'} has been told.');
}

class _Sign extends ConsumerStatefulWidget {
  const _Sign(this.paper, this.openFirst, this.company);
  final Json paper;
  final VoidCallback openFirst;

  /// Signing for a company also asks for a position and a clear yes.
  final bool company;
  @override
  ConsumerState<_Sign> createState() => _SignState();
}

class _SignState extends ConsumerState<_Sign> {
  late final _name = TextEditingController(text: ref.read(sessionProvider).user?.name);
  final List<List<Offset>> _strokes = [];
  Size _pad = Size.zero;
  final _position = TextEditingController();
  bool _busy = false, _agreed = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _position.dispose();
    super.dispose();
  }

  Future<String> _png() async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..scale(2);
    _Ink(_strokes, Colors.black).paint(canvas, _pad);
    final image = await recorder.endRecording().toImage((_pad.width * 2).round(), (_pad.height * 2).round());
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    return 'data:image/png;base64,${base64Encode(bytes!.buffer.asUint8List())}';
  }

  Future<void> _sign() async {
    final problem = _name.text.trim().isEmpty ? 'Enter your full name.' : widget.company && _position.text.trim().isEmpty ? 'Enter your position in the company.' : _strokes.fold(0, (sum, stroke) => sum + stroke.length) < 8 ? 'Draw your signature in the box.' : widget.company && !_agreed ? 'Tick the box to say you agree.' : null;
    if (problem != null) return setState(() => _error = problem);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final name = _name.text.trim(), image = await _png();
      if (widget.company) {
        await ref.read(apiProvider).post('/business/documents/${widget.paper.id}/sign', {'name': name, 'title': _position.text.trim(), 'agree': _agreed, 'signatureImage': image});
      } else {
        await ref.read(apiProvider).post('/tenant/documents/${widget.paper.id}/signature', {'signedName': name, 'signatureImage': image});
      }
      if (mounted) Navigator.pop(context, true);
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
  Widget build(BuildContext context) {
    final t = context.tone;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('Read the whole paper before you sign. You can’t undo this.', style: Type.body.copyWith(color: t.body)),
      LinkBtn('Open the paper', onTap: widget.openFirst),
      const SizedBox(height: 8),
      Field('Your full name', controller: _name, maxLength: 120, capitals: TextCapitalization.words),
      if (widget.company) ...[const SizedBox(height: 16), Field('Your position', controller: _position, hint: 'Operations manager', maxLength: 120, capitals: TextCapitalization.sentences)],
      const SizedBox(height: 16),
      Row(children: [
        Expanded(child: Text('Your signature', style: Type.small.copyWith(color: t.ink, fontWeight: FontWeight.w500))),
        LinkBtn('Clear', onTap: _strokes.isEmpty ? null : () => setState(_strokes.clear)),
      ]),
      LayoutBuilder(builder: (context, box) {
        _pad = Size(box.maxWidth, 170);
        return Semantics(
          label: 'Signature box. Draw with your finger.',
          child: Container(
            height: 170, decoration: BoxDecoration(color: t.surface, borderRadius: BorderRadius.circular(14), border: Border.all(color: t.strong)), clipBehavior: Clip.antiAlias,
            // Claims the drag at once so the sheet doesn't scroll while signing.
            child: GestureDetector(
              onVerticalDragStart: (_) {}, onHorizontalDragStart: (_) {},
              child: Listener(
                onPointerDown: (e) => setState(() => _strokes.add([e.localPosition])),
                onPointerMove: (e) => setState(() => _strokes.last.add(e.localPosition)),
                child: CustomPaint(size: _pad, painter: _Ink(_strokes, t.ink)),
              ),
            ),
          ),
        );
      }),
      if (widget.company) ...[const SizedBox(height: 8), CheckRow(title: 'I read it and agree to sign electronically', value: _agreed, onChanged: (value) => setState(() => _agreed = value))],
      if (_error != null) ...[const SizedBox(height: 14), Notice(_error!)],
      const SizedBox(height: 18),
      Btn('Sign', busy: _busy, onTap: _sign),
    ]);
  }
}

class _Ink extends CustomPainter {
  _Ink(this.strokes, this.color) : points = strokes.fold(0, (sum, stroke) => sum + stroke.length);
  final List<List<Offset>> strokes;
  final Color color;
  final int points;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = color..strokeWidth = 2.6..style = PaintingStyle.stroke..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round;
    for (final stroke in strokes) {
      if (stroke.isEmpty) continue;
      final path = Path()..moveTo(stroke.first.dx, stroke.first.dy);
      for (final point in stroke.skip(1)) {
        path.lineTo(point.dx, point.dy);
      }
      canvas.drawPath(path, paint);
    }
  }

  @override
  bool shouldRepaint(_Ink old) => old.points != points || old.color != color;
}
