import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// The building on its teal square, as on the home-screen icon.
class BrandIcon extends StatelessWidget {
  const BrandIcon({super.key, this.size = 52});
  final double size;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [AppColors.teal, AppColors.forest800],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(size * 0.3),
      ),
      child: Icon(Icons.location_city, color: Colors.white, size: size * 0.55),
    ),
  );
}

class _BrandName extends StatelessWidget {
  const _BrandName({required this.size, this.color, this.accent});
  final double size;
  final Color? color;
  final Color? accent;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Text.rich(
      TextSpan(
        children: [
          TextSpan(
            text: 'Civic',
            style: TextStyle(color: color ?? scheme.onSurface),
          ),
          TextSpan(
            text: 'Watch',
            style: TextStyle(color: accent ?? scheme.primary),
          ),
        ],
      ),
      semanticsLabel: 'CivicWatch',
      style: TextStyle(fontSize: size, fontWeight: FontWeight.w800, letterSpacing: -0.3, height: 1.2),
    );
  }
}

/// The icon above the name, for the signed-out screens.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 52, this.onPhoto = false});
  final double size;

  /// White lettering, for on top of a dark photo.
  final bool onPhoto;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      BrandIcon(size: size),
      const SizedBox(height: 10),
      _BrandName(
        size: size * 0.4,
        color: onPhoto ? Colors.white : null,
        accent: onPhoto ? const Color(0xFF5EEAD4) : null,
      ),
    ],
  );
}

/// The icon next to the name, for the top bar of a home screen.
class BrandTitle extends StatelessWidget {
  const BrandTitle({super.key});

  @override
  Widget build(BuildContext context) => const Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      BrandIcon(size: 30),
      SizedBox(width: 9),
      Flexible(child: _BrandName(size: 19)),
    ],
  );
}
