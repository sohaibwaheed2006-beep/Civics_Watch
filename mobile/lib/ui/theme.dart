import 'package:material_ui/material_ui.dart';

/// Brand palette, taken from the web app's Tailwind config.
class AppColors {
  AppColors._();

  static const teal = Color(0xFF0D9488); // brand-600
  static const tealDark = Color(0xFF0F766E); // brand-700
  static const tealLight = Color(0xFF2DD4BF); // brand-400
  static const forest = Color(0xFF002018); // deep brand green
  static const forest800 = Color(0xFF0A3028);

  static const slate = Color(0xFF64748B);
  static const amber = Color(0xFFD97706);
  static const yellow = Color(0xFFCA8A04);
  static const blue = Color(0xFF2563EB);
  static const sky = Color(0xFF0284C7);
  static const indigo = Color(0xFF4F46E5);
  static const emerald = Color(0xFF059669);
  static const rose = Color(0xFFE11D48);
  static const red = Color(0xFFDC2626);
  static const purple = Color(0xFF9333EA);
}

/// Corner sizes.
class AppRadius {
  AppRadius._();
  static const control = 12.0;
  static const card = 16.0;
  static const hero = 20.0;
}

/// Background, border and text shades of one accent colour, for the current
/// theme. Text keeps at least 4.5:1 on its background.
class Tone {
  const Tone({required this.background, required this.border, required this.text});
  final Color background;
  final Color border;
  final Color text;

  factory Tone.of(BuildContext context, Color color) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Tone(
      background: color.withValues(alpha: dark ? 0.22 : 0.11),
      border: color.withValues(alpha: dark ? 0.42 : 0.26),
      text: dark ? Color.lerp(color, Colors.white, 0.46)! : Color.lerp(color, Colors.black, 0.28)!,
    );
  }
}

ThemeData buildTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final base = ColorScheme.fromSeed(seedColor: AppColors.teal, brightness: brightness);
  final scheme = base.copyWith(
    // The brand teal, a touch deeper so white text on it is easy to read.
    primary: dark ? AppColors.tealLight : const Color(0xFF0B857A),
    onPrimary: dark ? AppColors.forest : Colors.white,
    error: dark ? const Color(0xFFFB7185) : const Color(0xFFC8193F),
    onError: dark ? const Color(0xFF3B0412) : Colors.white,
    surface: dark ? const Color(0xFF0E1A17) : Colors.white,
    surfaceContainerLowest: dark ? const Color(0xFF09120F) : const Color(0xFFF8FAFC),
    surfaceContainerLow: dark ? const Color(0xFF111E1B) : const Color(0xFFF1F5F9),
    surfaceContainer: dark ? const Color(0xFF152421) : const Color(0xFFEEF2F6),
    surfaceContainerHigh: dark ? const Color(0xFF1B2D29) : const Color(0xFFE6EBF0),
    surfaceContainerHighest: dark ? const Color(0xFF233732) : const Color(0xFFDFE6EC),
    onSurface: dark ? const Color(0xFFE8F1EE) : const Color(0xFF14211D),
    onSurfaceVariant: dark ? const Color(0xFFA6B8B2) : const Color(0xFF52625D),
    outline: dark ? const Color(0xFF50645D) : const Color(0xFFAAB8B4),
    outlineVariant: dark ? const Color(0xFF26342F) : const Color(0xFFE2E8F0),
  );
  final link = dark ? AppColors.tealLight : AppColors.tealDark;

  // Weights live here so every screen gets the same ones. Slightly tighter
  // than the default spacing, which reads loose at these sizes.
  const text = TextTheme(
    headlineMedium: TextStyle(fontSize: 27, fontWeight: FontWeight.w800, letterSpacing: -0.4, height: 1.2),
    headlineSmall: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, letterSpacing: -0.4, height: 1.2),
    titleLarge: TextStyle(fontSize: 21, fontWeight: FontWeight.w800, letterSpacing: -0.3, height: 1.25),
    titleMedium: TextStyle(fontSize: 16.5, fontWeight: FontWeight.w800, letterSpacing: -0.1),
    titleSmall: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700, letterSpacing: 0),
    bodyLarge: TextStyle(fontSize: 16, letterSpacing: 0.05),
    bodyMedium: TextStyle(fontSize: 14, letterSpacing: 0.05),
    bodySmall: TextStyle(fontSize: 12.5, letterSpacing: 0.05),
    labelLarge: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, letterSpacing: 0),
    labelMedium: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500, letterSpacing: 0.05),
    labelSmall: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, letterSpacing: 0.05),
  );

  final radius = BorderRadius.circular(AppRadius.control);
  final shape = RoundedRectangleBorder(borderRadius: radius);
  const buttonText = TextStyle(fontWeight: FontWeight.w600, fontSize: 15, letterSpacing: 0);
  OutlineInputBorder field(Color color, [double width = 1]) => OutlineInputBorder(
    borderRadius: radius,
    borderSide: BorderSide(color: color, width: width),
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    textTheme: text,
    scaffoldBackgroundColor: scheme.surfaceContainerLowest,
    appBarTheme: AppBarTheme(
      backgroundColor: scheme.surfaceContainerLowest,
      foregroundColor: scheme.onSurface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0.5,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontSize: 18,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.1,
        color: scheme.onSurface,
      ),
    ),
    cardTheme: CardThemeData(
      color: scheme.surface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.card),
        side: BorderSide(color: scheme.outlineVariant),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 15),
      prefixIconColor: scheme.onSurfaceVariant,
      suffixIconColor: scheme.onSurfaceVariant,
      helperMaxLines: 3,
      errorMaxLines: 3,
      border: field(scheme.outline),
      enabledBorder: field(dark ? scheme.outline : const Color(0xFFCBD5DB)),
      disabledBorder: field(scheme.outlineVariant),
      focusedBorder: field(scheme.primary, 1.6),
      errorBorder: field(scheme.error),
      focusedErrorBorder: field(scheme.error, 1.6),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: const Size(64, 48), shape: shape, textStyle: buttonText),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(64, 48),
        shape: shape,
        foregroundColor: link,
        side: BorderSide(color: dark ? scheme.outline : const Color(0xFFCBD5DB)),
        textStyle: buttonText,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: link,
        minimumSize: const Size(48, 48),
        textStyle: buttonText.copyWith(fontSize: 14),
      ),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: scheme.primary,
      foregroundColor: scheme.onPrimary,
      elevation: 3,
      highlightElevation: 5,
      extendedTextStyle: buttonText,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.card)),
    ),
    chipTheme: ChipThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      side: BorderSide(color: scheme.outlineVariant),
      backgroundColor: scheme.surface,
      labelStyle: text.labelLarge?.copyWith(color: scheme.onSurface),
      iconTheme: IconThemeData(color: scheme.primary, size: 18),
    ),
    listTileTheme: ListTileThemeData(
      iconColor: scheme.onSurfaceVariant,
      titleTextStyle: text.titleSmall?.copyWith(color: scheme.onSurface),
      subtitleTextStyle: text.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
    ),
    dividerTheme: DividerThemeData(color: scheme.outlineVariant, space: 1, thickness: 1),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: shape,
      contentTextStyle: TextStyle(fontSize: 14, height: 1.35, color: scheme.onInverseSurface),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.hero)),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      dragHandleColor: scheme.outline,
    ),
  );
}
