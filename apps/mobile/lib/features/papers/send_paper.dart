import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api.dart';
import '../../core/files.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'papers.dart';

/// What the server calls each paper, and what people call it.
const _types = {'Government ID': 'ID', 'Proof of Insurance': 'Renter insurance', 'Occupancy Permit': 'Occupancy permit', 'Income Verification': 'Proof of income', 'Other': 'Something else'};
const _expiring = {'Proof of Insurance', 'Occupancy Permit'};

Future<void> openSendPaper(BuildContext context, WidgetRef ref) async {
  if (await showSheet<bool>(context, title: 'Send a paper', builder: (_) => const _SendPaper()) != true) return;
  ref.invalidate(papersProvider);
  if (context.mounted) toast(context, 'Sent to your landlord.');
}

class _SendPaper extends ConsumerStatefulWidget {
  const _SendPaper();
  @override
  ConsumerState<_SendPaper> createState() => _SendPaperState();
}

class _SendPaperState extends ConsumerState<_SendPaper> {
  String _type = _types.keys.first;
  DateTime? _expires;
  XFile? _photo;
  bool _busy = false;
  String? _error;

  Future<void> _send() async {
    final problem = _photo == null ? 'Add a photo of the paper.' : _expiring.contains(_type) && _expires == null ? 'Choose the date it expires.' : null;
    if (problem != null) return setState(() => _error = problem);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(apiProvider).upload('/tenant/documents', field: 'file', files: [_photo!], fields: {
        'name': _types[_type], 'type': _type, 'category': 'upload', if (_expires != null && _expiring.contains(_type)) 'expirationDate': isoDay(_expires!),
      });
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
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Chips(options: _types, selected: _type, onSelect: (value) => setState(() => _type = value)),
    const SizedBox(height: 18),
    if (_expiring.contains(_type)) ...[
      Btn(_expires == null ? 'When does it expire?' : 'Expires ${MaterialLocalizations.of(context).formatMediumDate(_expires!)}', kind: BtnKind.outline, icon: Ic.calendar, onTap: () async {
        final now = DateTime.now();
        final day = await showDatePicker(context: context, firstDate: now, lastDate: DateTime(now.year + 10), initialDate: _expires ?? now, helpText: 'Expires on');
        if (day != null) setState(() => _expires = day);
      }),
      const SizedBox(height: 12),
    ],
    if (_photo == null)
      Btn('Add a photo', kind: BtnKind.outline, icon: Ic.camera, onTap: () async {
        final photo = await pickOnePhoto(context);
        if (photo != null) setState(() => _photo = photo);
      })
    else
      PickedPhoto(_photo!, width: double.infinity, height: 200, onRemove: () => setState(() => _photo = null)),
    if (_error != null) ...[const SizedBox(height: 14), Notice(_error!)],
    const SizedBox(height: 18),
    Btn('Send', busy: _busy, onTap: _send),
    const SizedBox(height: 10),
    Text('Only your landlord and their staff can see it.', style: Type.small.copyWith(color: context.tone.muted)),
  ]);
}
