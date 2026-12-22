import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// The web app's colours, light and dark.
class Tone extends ThemeExtension<Tone> {
  const Tone({
    required this.app, required this.surface, required this.sunk, required this.line, required this.strong,
    required this.brand, required this.link, required this.ink, required this.body, required this.muted, required this.soft,
    required this.ok, required this.okSoft, required this.warn, required this.warnSoft, required this.danger, required this.dangerSoft,
  });
  final Color app, surface, sunk, line, strong, brand, link, ink, body, muted, soft;
  final Color ok, okSoft, warn, warnSoft, danger, dangerSoft;

  static const onBrand = Color(0xFFFFFFFF), onBrandSoft = Color(0xFFD5D9F2), indigo = Color(0xFF2A3488);

  static const light = Tone(
    app: Color(0xFFFAFAFA), surface: Color(0xFFFFFFFF), sunk: Color(0xFFEFEFED), line: Color(0xFFE2E2DC), strong: Color(0xFFC5C4B9),
    brand: indigo, link: indigo, ink: Color(0xFF1A1A17), body: Color(0xFF44433C), muted: Color(0xFF5F5E55), soft: Color(0xFFE3E5F5),
    ok: Color(0xFF15803D), okSoft: Color(0xFFDCFCE7), warn: Color(0xFF92400E), warnSoft: Color(0xFFFEF3C7),
    danger: Color(0xFFB91C1C), dangerSoft: Color(0xFFFEE2E2),
  );
  static const dark = Tone(
    app: Color(0xFF0B0E13), surface: Color(0xFF12161D), sunk: Color(0xFF1A1F28), line: Color(0xFF232934), strong: Color(0xFF323946),
    brand: Color(0xFF3D4AB0), link: Color(0xFF979FD6), ink: Color(0xFFF6F7F9), body: Color(0xFFC4C9D2), muted: Color(0xFF939BA8), soft: Color(0xFF232A55),
    ok: Color(0xFF4ADE80), okSoft: Color(0xFF12301F), warn: Color(0xFFFBBF24), warnSoft: Color(0xFF33270D),
    danger: Color(0xFFF87171), dangerSoft: Color(0xFF3A1717),
  );

  @override
  Tone copyWith() => this;
  @override
  Tone lerp(Tone? other, double t) => t < 0.5 ? this : other ?? this;
}

extension ToneOf on BuildContext {
  Tone get tone => Theme.of(this).extension<Tone>()!;
}

/// Type sizes from the design. Colours come from [Tone].
abstract final class Type {
  static const display = TextStyle(fontSize: 30, height: 1.15, fontWeight: FontWeight.w600, letterSpacing: -0.6);
  static const title = TextStyle(fontSize: 20, height: 1.25, fontWeight: FontWeight.w600);
  static const section = TextStyle(fontSize: 18, height: 1.3, fontWeight: FontWeight.w600);
  static const strong = TextStyle(fontSize: 16, height: 1.4, fontWeight: FontWeight.w600);
  static const body = TextStyle(fontSize: 16, height: 1.4);
  static const small = TextStyle(fontSize: 15, height: 1.4);
  static const tiny = TextStyle(fontSize: 13, height: 1.35);
}

ThemeData buildTheme(Brightness brightness) {
  final t = brightness == Brightness.dark ? Tone.dark : Tone.light;
  final scheme = ColorScheme.fromSeed(seedColor: Tone.indigo, brightness: brightness).copyWith(
    primary: t.brand, onPrimary: Tone.onBrand, secondary: t.link, surface: t.surface, onSurface: t.ink,
    outline: t.strong, outlineVariant: t.line, error: t.danger, surfaceTint: Colors.transparent,
  );
  OutlineInputBorder border(Color color, [double width = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: color, width: width));
  final base = ThemeData(brightness: brightness, colorScheme: scheme, fontFamily: 'IBM Plex Sans', useMaterial3: true);
  return base.copyWith(
    extensions: [t],
    scaffoldBackgroundColor: t.app,
    canvasColor: t.surface,
    dividerColor: t.line,
    textTheme: base.textTheme.apply(bodyColor: t.body, displayColor: t.ink).copyWith(bodyMedium: Type.body.copyWith(color: t.body, fontFamily: 'IBM Plex Sans')),
    textSelectionTheme: TextSelectionThemeData(cursorColor: t.link, selectionHandleColor: t.link, selectionColor: t.link.withValues(alpha: 0.25)),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: t.link),
    inputDecorationTheme: InputDecorationThemeData(
      filled: true, fillColor: t.surface, hintStyle: Type.body.copyWith(color: t.muted), errorMaxLines: 3,
      errorStyle: Type.small.copyWith(color: t.danger),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
      enabledBorder: border(t.strong), focusedBorder: border(t.link, 2), errorBorder: border(t.danger), focusedErrorBorder: border(t.danger, 2),
      disabledBorder: border(t.line),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating, backgroundColor: brightness == Brightness.dark ? t.sunk : t.ink, elevation: 0,
      contentTextStyle: Type.small.copyWith(color: Colors.white, fontFamily: 'IBM Plex Sans'),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: t.app, showDragHandle: true, dragHandleColor: t.strong,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
    ),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {
      TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
      TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
    }),
  );
}

/// Status bar icons that read on the screen's top edge.
SystemUiOverlayStyle barsFor(BuildContext context, {bool onDark = false}) {
  final dark = Theme.of(context).brightness == Brightness.dark;
  return (onDark || dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
    statusBarColor: Colors.transparent,
    systemNavigationBarColor: Colors.transparent,
    systemNavigationBarIconBrightness: dark ? Brightness.light : Brightness.dark,
  );
}
