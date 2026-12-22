import 'dart:math' as math;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'api.dart';
import 'config.dart';
import 'format.dart';
import 'icons.dart';
import 'theme.dart';

enum BtnKind { brand, white, outline, danger }

class Btn extends StatelessWidget {
  const Btn(this.label, {super.key, required this.onTap, this.kind = BtnKind.brand, this.busy = false, this.expand = true, this.icon});
  final String label;
  final VoidCallback? onTap;
  final BtnKind kind;
  final bool busy, expand;
  final Ic? icon;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    final (background, foreground) = switch (kind) {
      BtnKind.brand => (t.brand, Tone.onBrand),
      BtnKind.white => (Colors.white, Tone.indigo),
      BtnKind.outline => (t.surface, t.ink),
      BtnKind.danger => (t.surface, t.danger),
    };
    final enabled = onTap != null && !busy;
    final outlined = kind == BtnKind.outline || kind == BtnKind.danger;
    final button = Semantics(
      button: true, enabled: enabled, label: busy ? '$label, working' : null,
      child: Opacity(
        opacity: onTap == null && !busy ? 0.45 : 1,
        child: Material(
          color: background,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: outlined ? BorderSide(color: t.strong) : BorderSide.none),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: enabled ? onTap : null,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 54),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 10),
                child: Row(
                  mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (busy)
                      SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: foreground))
                    else ...[
                      if (icon != null) ...[AppIcon(icon!, color: foreground, size: 21), const SizedBox(width: 10)],
                      Flexible(child: Text(label, textAlign: TextAlign.center, style: Type.strong.copyWith(fontSize: 17, height: 1.2, color: foreground))),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
    return expand ? SizedBox(width: double.infinity, child: button) : button;
  }
}

/// A text link with a full-size touch area.
class LinkBtn extends StatelessWidget {
  const LinkBtn(this.label, {super.key, required this.onTap, this.underline = false, this.color});
  final String label;
  final VoidCallback? onTap;
  final bool underline;
  final Color? color;

  @override
  Widget build(BuildContext context) => InkWell(
    onTap: onTap,
    borderRadius: BorderRadius.circular(8),
    child: ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 44, minWidth: 44),
      child: Align(
        alignment: AlignmentDirectional.centerStart, widthFactor: 1, heightFactor: 1,
        child: Text(label, style: Type.strong.copyWith(
          color: color ?? context.tone.link, fontWeight: underline ? FontWeight.w500 : FontWeight.w600,
          decoration: underline ? TextDecoration.underline : null, decorationColor: color ?? context.tone.link,
        )),
      ),
    ),
  );
}

class IconBtn extends StatelessWidget {
  const IconBtn(this.icon, {super.key, required this.label, required this.onTap, this.color, this.background, this.size = 24, this.filled = false});
  final Ic icon;
  final String label;
  final VoidCallback? onTap;
  final Color? color, background;
  final double size;
  final bool filled;

  @override
  Widget build(BuildContext context) => Tooltip(
    message: label,
    child: Material(
      color: background ?? Colors.transparent,
      shape: const CircleBorder(),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: SizedBox.square(dimension: 44, child: Center(child: AppIcon(icon, color: color ?? context.tone.ink, size: size, filled: filled))),
      ),
    ),
  );
}

class Field extends StatefulWidget {
  const Field(this.label, {
    super.key, required this.controller, this.error, this.hint, this.keyboard, this.password = false, this.autofill, this.action,
    this.onSubmitted, this.onChanged, this.lines = 1, this.maxLength, this.capitals = TextCapitalization.none, this.bigLabel = false,
    this.optional = false, this.formatters, this.autofocus = false,
  });
  final String label;
  final TextEditingController controller;
  final String? error, hint;
  final TextInputType? keyboard;
  final bool password, bigLabel, optional, autofocus;
  final Iterable<String>? autofill;
  final TextInputAction? action;
  final ValueChanged<String>? onSubmitted, onChanged;
  final int lines;
  final int? maxLength;
  final TextCapitalization capitals;
  final List<TextInputFormatter>? formatters;

  @override
  State<Field> createState() => _FieldState();
}

class _FieldState extends State<Field> {
  bool _hidden = true;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      ExcludeSemantics(
        child: Text.rich(TextSpan(text: widget.label, children: [
          if (widget.optional) TextSpan(text: ' (optional)', style: TextStyle(color: t.muted, fontWeight: FontWeight.w400)),
        ]), style: (widget.bigLabel ? Type.section : Type.small.copyWith(fontWeight: FontWeight.w500)).copyWith(color: t.ink)),
      ),
      SizedBox(height: widget.bigLabel ? 10 : 7),
      Semantics(
        label: widget.optional ? '${widget.label}, optional' : widget.label,
        child: TextField(
          controller: widget.controller,
          autofocus: widget.autofocus,
          obscureText: widget.password && _hidden,
          keyboardType: widget.keyboard ?? (widget.lines > 1 ? TextInputType.multiline : null),
          autofillHints: widget.autofill,
          autocorrect: !widget.password && widget.keyboard != TextInputType.emailAddress,
          enableSuggestions: !widget.password,
          textInputAction: widget.action,
          textCapitalization: widget.capitals,
          onSubmitted: widget.onSubmitted,
          onChanged: widget.onChanged,
          inputFormatters: [if (widget.maxLength != null) LengthLimitingTextInputFormatter(widget.maxLength), ...?widget.formatters],
          minLines: widget.lines, maxLines: widget.password ? 1 : math.max(widget.lines, widget.lines > 1 ? 8 : 1),
          style: Type.body.copyWith(color: t.ink),
          decoration: InputDecoration(
            hintText: widget.hint, errorText: widget.error,
            suffixIcon: widget.password
                ? Padding(
                    padding: const EdgeInsets.only(right: 5),
                    child: IconBtn(_hidden ? Ic.eye : Ic.eyeOff, label: _hidden ? 'Show password' : 'Hide password', size: 22, color: t.muted, onTap: () => setState(() => _hidden = !_hidden)),
                  )
                : null,
          ),
        ),
      ),
    ]);
  }
}

/// A listing photo. The demo photos ship with the app; everything else is downloaded and kept.
class Photo extends StatelessWidget {
  const Photo(this.url, {super.key, this.height, this.width = double.infinity, this.radius = 18, this.label});
  final String? url;
  final double? height, width;
  final double radius;
  final String? label;

  static final _bundled = RegExp(r'^/images/(property-[123]\.jpg)$');

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    final source = url ?? '';
    Widget blank([bool failed = false]) => ColoredBox(color: t.sunk, child: failed ? Center(child: AppIcon(Ic.building, color: t.strong, size: 40)) : null);
    final match = _bundled.firstMatch(source);
    final screen = MediaQuery.of(context);
    final Widget image = switch (source) {
      '' => blank(true),
      _ when match != null => Image.asset('assets/images/${match[1]}', fit: BoxFit.cover),
      _ => CachedNetworkImage(
        imageUrl: source.startsWith('/') ? '${Config.webUrl}$source' : source,
        fit: BoxFit.cover,
        memCacheWidth: ((width == null || width == double.infinity ? screen.size.width : width!) * screen.devicePixelRatio).round(),
        fadeInDuration: const Duration(milliseconds: 150),
        placeholder: (_, _) => blank(),
        errorWidget: (_, _, _) => blank(true),
      ),
    };
    return Semantics(
      image: true, label: label, excludeSemantics: label == null,
      child: ClipRRect(borderRadius: BorderRadius.circular(radius), child: SizedBox(width: width, height: height, child: image)),
    );
  }
}

class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.size = 44});
  final String name;
  final double size;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      width: size, height: size, alignment: Alignment.center,
      decoration: BoxDecoration(color: context.tone.soft, shape: BoxShape.circle),
      child: Text(initials(name), textScaler: TextScaler.noScaling, style: TextStyle(color: context.tone.link, fontWeight: FontWeight.w600, fontSize: size * 0.36)),
    ),
  );
}

enum Mood { plain, good, wait, bad }

class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, this.mood = Mood.plain});
  final String text;
  final Mood mood;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    final (background, foreground) = switch (mood) {
      Mood.plain => (t.soft, t.link),
      Mood.good => (t.okSoft, t.ok),
      Mood.wait => (t.warnSoft, t.warn),
      Mood.bad => (t.dangerSoft, t.danger),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(7)),
      child: Text(text, style: Type.tiny.copyWith(color: foreground, fontWeight: FontWeight.w600)),
    );
  }
}

/// Back button and title, for every screen opened on top of a tab.
class PageHead extends StatelessWidget implements PreferredSizeWidget {
  const PageHead(this.title, {super.key, this.subtitle, this.action, this.line = false, this.close = false});
  final String title;
  final String? subtitle;
  final Widget? action;
  final bool line, close;

  @override
  Size get preferredSize => const Size.fromHeight(60);

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return AnnotatedRegion(
      value: barsFor(context),
      child: Container(
        decoration: BoxDecoration(color: line ? t.surface : t.app, border: line ? Border(bottom: BorderSide(color: t.line)) : null),
        child: SafeArea(
          bottom: false,
          child: SizedBox(
            height: 60,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Row(children: [
                IconBtn(close ? Ic.close : Ic.back, label: 'Back', onTap: () => context.canPop() ? context.pop() : context.go('/home')),
                const SizedBox(width: 6),
                Expanded(
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Semantics(header: true, child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.3), style: Type.title.copyWith(color: t.ink))),
                    if (subtitle != null && subtitle!.isNotEmpty)
                      Text(subtitle!, maxLines: 1, overflow: TextOverflow.ellipsis, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.2), style: Type.tiny.copyWith(fontSize: 14, color: t.muted)),
                  ]),
                ),
                ?action,
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// A screen with a back button, scrolling content and an optional button that stays at the bottom.
class SubPage extends StatelessWidget {
  const SubPage({super.key, required this.title, required this.children, this.footer, this.error, this.scroll, this.onRefresh, this.action, this.subtitle});
  final String title;
  final String? subtitle;
  final List<Widget> children;
  final Widget? footer, action;

  /// Shown right above the button, so it is seen however far the page is scrolled.
  final String? error;
  final ScrollController? scroll;
  final Future<void> Function()? onRefresh;

  @override
  Widget build(BuildContext context) {
    final list = ListView(
      controller: scroll,
      padding: EdgeInsets.fromLTRB(22, 6, 22, 24 + (footer == null ? MediaQuery.paddingOf(context).bottom : 0)),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      children: children,
    );
    return Scaffold(
      appBar: PageHead(title, subtitle: subtitle, action: action),
      body: Column(children: [
        Expanded(child: onRefresh == null ? list : RefreshIndicator(onRefresh: onRefresh!, child: list)),
        if (footer != null) FooterBar(error == null ? footer! : Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [Notice(error!), const SizedBox(height: 10), footer!])),
      ]),
    );
  }
}

/// Space under the last thing on screen, clear of the phone's own bar.
double bottomGap(BuildContext context, [double plain = 18]) {
  final inset = MediaQuery.paddingOf(context).bottom;
  return inset > 0 ? inset + 10 : plain;
}

class FooterBar extends StatelessWidget {
  const FooterBar(this.child, {super.key});
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(padding: EdgeInsets.fromLTRB(22, 8, 22, bottomGap(context)), child: child);
}

/// The big title at the top of a tab.
class TabTitle extends StatelessWidget {
  const TabTitle(this.text, {super.key, this.action});
  final String text;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Row(children: [
    Expanded(child: Semantics(header: true, child: Text(text, style: Type.display.copyWith(color: context.tone.ink)))),
    ?action,
  ]);
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing, this.top = 26, this.bottom = 12});
  final String text;
  final Widget? trailing;
  final double top, bottom;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(top: top, bottom: bottom),
    child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
      Expanded(child: Semantics(header: true, child: Text(text, style: Type.section.copyWith(color: context.tone.ink)))),
      ?trailing,
    ]),
  );
}

class Rule extends StatelessWidget {
  const Rule({super.key, this.space = 18});
  final double space;
  @override
  Widget build(BuildContext context) => Padding(padding: EdgeInsets.symmetric(vertical: space), child: Container(height: 1, color: context.tone.line));
}

/// One line of a list: what it is on the left, the value or an arrow on the right.
class RowItem extends StatelessWidget {
  const RowItem({super.key, required this.title, this.subtitle, this.leading, this.trailing, this.onTap, this.arrow, this.last = false, this.unread = false});
  final String title;
  final String? subtitle;
  final Widget? leading, trailing;
  final VoidCallback? onTap;
  final bool? arrow;
  final bool last, unread;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return MergeSemantics(
      child: InkWell(
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 60),
          padding: const EdgeInsets.symmetric(vertical: 13),
          decoration: BoxDecoration(border: last ? null : Border(bottom: BorderSide(color: t.line))),
          child: Row(children: [
            if (leading != null) ...[leading!, const SizedBox(width: 14)],
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: Type.strong.copyWith(color: t.ink, fontWeight: unread ? FontWeight.w700 : FontWeight.w600)),
                if (subtitle != null && subtitle!.isNotEmpty)
                  Text(subtitle!, maxLines: 2, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: unread ? t.ink : t.body)),
              ]),
            ),
            if (trailing != null) ...[const SizedBox(width: 12), trailing!],
            if (arrow ?? (onTap != null && trailing == null)) ...[const SizedBox(width: 8), AppIcon(Ic.next, color: t.muted, size: 20)],
          ]),
        ),
      ),
    );
  }
}

/// Label and value, for bills and lease terms.
class Fact extends StatelessWidget {
  const Fact(this.label, this.value, {super.key, this.strong = false});
  final String label, value;
  final bool strong;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: LayoutBuilder(builder: (context, box) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      ConstrainedBox(constraints: BoxConstraints(maxWidth: box.maxWidth * .55), child: Text(label, style: Type.body.copyWith(color: strong ? context.tone.ink : context.tone.body, fontWeight: strong ? FontWeight.w600 : null))),
      const SizedBox(width: 16),
      Expanded(child: Text(value, textAlign: TextAlign.right, style: Type.body.copyWith(color: context.tone.ink, fontWeight: strong ? FontWeight.w600 : FontWeight.w500))),
    ])),
  );
}

/// One of several choices, with a radio mark.
class ChoiceCard extends StatelessWidget {
  const ChoiceCard({super.key, required this.title, this.subtitle, required this.selected, required this.onTap});
  final String title;
  final String? subtitle;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return Semantics(
      inMutuallyExclusiveGroup: true, checked: selected,
      child: Material(
        color: t.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: selected ? t.link : t.strong, width: selected ? 2 : 1)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 66),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(children: [
                Container(
                  width: 20, height: 20, padding: const EdgeInsets.all(3),
                  decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: selected ? t.link : t.muted, width: 1.5)),
                  child: selected ? DecoratedBox(decoration: BoxDecoration(shape: BoxShape.circle, color: t.link)) : null,
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(title, style: Type.strong.copyWith(color: t.ink)),
                    if (subtitle != null && subtitle!.isNotEmpty) Text(subtitle!, style: Type.small.copyWith(color: t.body)),
                  ]),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

class Chips<T> extends StatelessWidget {
  const Chips({super.key, required this.options, required this.selected, required this.onSelect});
  final Map<T, String> options;
  final T? selected;
  final ValueChanged<T> onSelect;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return Wrap(spacing: 8, runSpacing: 8, children: [
      for (final MapEntry(:key, :value) in options.entries)
        Semantics(
          button: true, selected: key == selected,
          child: Material(
            color: key == selected ? t.brand : t.surface,
            shape: StadiumBorder(side: BorderSide(color: key == selected ? t.brand : t.strong)),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () => onSelect(key),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 44),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  child: Align(widthFactor: 1, heightFactor: 1, child: Text(value, style: Type.small.copyWith(fontWeight: FontWeight.w500, color: key == selected ? Tone.onBrand : t.ink))),
                ),
              ),
            ),
          ),
        ),
    ]);
  }
}

/// A yes/no line: the whole row can be tapped.
class CheckRow extends StatelessWidget {
  const CheckRow({super.key, required this.title, this.subtitle, required this.value, required this.onChanged});
  final String title;
  final String? subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: InkWell(
      onTap: () => onChanged(!value),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: Type.strong.copyWith(color: context.tone.ink)),
              if (subtitle != null) Text(subtitle!, style: Type.small.copyWith(color: context.tone.body)),
            ]),
          ),
          const SizedBox(width: 12),
          Transform.scale(
            scale: 1.25,
            child: Checkbox(
              value: value, onChanged: (next) => onChanged(next ?? false), activeColor: context.tone.brand, checkColor: Colors.white,
              side: BorderSide(color: context.tone.muted, width: 1.5), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
            ),
          ),
        ]),
      ),
    ),
  );
}

/// Counts up and down, for guests.
class Stepper2 extends StatelessWidget {
  const Stepper2({super.key, required this.label, required this.value, required this.min, required this.max, required this.onChanged});
  final String label;
  final int value, min, max;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) => Row(children: [
    Expanded(child: Text(label, style: Type.strong.copyWith(color: context.tone.ink))),
    IconBtn(Ic.minus, label: 'Fewer', background: context.tone.sunk, onTap: value > min ? () => onChanged(value - 1) : null, color: value > min ? null : context.tone.strong),
    SizedBox(width: 52, child: Semantics(liveRegion: true, child: Text('$value', textAlign: TextAlign.center, style: Type.section.copyWith(color: context.tone.ink)))),
    IconBtn(Ic.plus, label: 'More', background: context.tone.sunk, onTap: value < max ? () => onChanged(value + 1) : null, color: value < max ? null : context.tone.strong),
  ]);
}

class EmptyNote extends StatelessWidget {
  const EmptyNote({super.key, required this.title, required this.body, this.button, this.onTap, this.top = 56});
  final String title, body;
  final String? button;
  final VoidCallback? onTap;
  final double top;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(top: top, bottom: 24),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(title, style: Type.title.copyWith(color: context.tone.ink)),
      const SizedBox(height: 6),
      Text(body, style: Type.body.copyWith(color: context.tone.body)),
      if (button != null) ...[const SizedBox(height: 18), Btn(button!, onTap: onTap, expand: false)],
    ]),
  );
}

/// Shows loading, a failure with a way to try again, or the content.
/// Content that already loaded stays on screen while it is reloaded.
class Loaded<T> extends StatelessWidget {
  const Loaded(this.value, {super.key, required this.retry, required this.builder, this.loading});
  final AsyncValue<T> value;
  final VoidCallback retry;
  final Widget Function(T data) builder;
  final Widget? loading;

  @override
  Widget build(BuildContext context) {
    if (value.hasValue) return builder(value.requireValue);
    if (value.hasError) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(errorText(value.error!), textAlign: TextAlign.center, style: Type.body.copyWith(color: context.tone.body)),
            const SizedBox(height: 16),
            Btn('Try again', kind: BtnKind.outline, expand: false, onTap: retry),
          ]),
        ),
      );
    }
    return loading ?? const Center(child: Padding(padding: EdgeInsets.all(40), child: CircularProgressIndicator(strokeWidth: 3, semanticsLabel: 'Loading')));
  }
}

/// A plain inline message, such as a form error.
class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.mood = Mood.bad});
  final String text;
  final Mood mood;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    final (background, foreground) = switch (mood) {
      Mood.plain => (t.soft, t.ink),
      Mood.good => (t.okSoft, t.ok),
      Mood.wait => (t.warnSoft, t.warn),
      Mood.bad => (t.dangerSoft, t.danger),
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity, padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(14)),
        child: Text(text, style: Type.small.copyWith(color: foreground)),
      ),
    );
  }
}

void toast(BuildContext context, String text) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text)));
}

/// A sheet from the bottom edge that moves up with the keyboard.
Future<T?> showSheet<T>(BuildContext context, {required String title, required Widget Function(BuildContext) builder}) => showModalBottomSheet<T>(
  context: context, isScrollControlled: true, useSafeArea: true, useRootNavigator: true,
  builder: (sheet) => Padding(
    padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(sheet).bottom),
    child: Padding(
      padding: EdgeInsets.only(bottom: bottomGap(sheet)),
      child: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 22),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Semantics(header: true, child: Text(title, style: Type.title.copyWith(fontSize: 22, color: sheet.tone.ink))),
          const SizedBox(height: 16),
          builder(sheet),
        ]),
      ),
    ),
  ),
);

/// Asks before something that can't be undone. The button says what will happen.
Future<bool> confirm(BuildContext context, {required String title, required String body, required String action}) async =>
    await showSheet<bool>(context, title: title, builder: (sheet) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(body, style: Type.body.copyWith(color: sheet.tone.body)),
      const SizedBox(height: 20),
      Btn(action, kind: BtnKind.danger, onTap: () => Navigator.pop(sheet, true)),
      const SizedBox(height: 10),
      Btn('Go back', kind: BtnKind.outline, onTap: () => Navigator.pop(sheet, false)),
    ])) ?? false;
