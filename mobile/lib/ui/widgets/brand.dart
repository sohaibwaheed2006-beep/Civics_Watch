import 'package:material_ui/material_ui.dart';

/// The pin on its teal square, as on the home-screen icon.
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
          colors: [Color(0xFF14A697), Color(0xFF0B5A53)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(size * 0.3),
      ),
      child: const CustomPaint(painter: _PinPainter()),
    ),
  );
}

/// A map pin with a city building cut out of it. The numbers are those of
/// ic_launcher_foreground.xml, where the visible tile runs from 18 to 90.
class _PinPainter extends CustomPainter {
  const _PinPainter();

  static final _symbol = Path()
    ..fillType = PathFillType.evenOdd
    ..moveTo(54, 26)
    ..arcToPoint(const Offset(32.5, 47.5), radius: const Radius.circular(21.5), clockwise: false)
    ..cubicTo(32.5, 63, 48.9, 78.2, 52.5, 81.45)
    ..arcToPoint(const Offset(55.5, 81.45), radius: const Radius.circular(2.2), clockwise: false)
    ..cubicTo(59.1, 78.2, 75.5, 63, 75.5, 47.5)
    ..arcToPoint(const Offset(54, 26), radius: const Radius.circular(21.5), clockwise: false)
    ..close()
    ..addPolygon(const [
      Offset(40, 59.4), Offset(40, 48.8), Offset(48, 48.8), Offset(48, 38.2), Offset(54, 33.2), //
      Offset(60, 38.2), Offset(60, 44.6), Offset(68, 44.6), Offset(68, 59.4),
    ], true)
    ..addRect(const Rect.fromLTRB(52, 40.8, 56, 44.8))
    ..addRect(const Rect.fromLTRB(52, 47.4, 56, 51.4))
    ..addRect(const Rect.fromLTRB(52, 54, 56, 59.4))
    ..addRect(const Rect.fromLTRB(42.2, 52.2, 45.8, 55.8))
    ..addRect(const Rect.fromLTRB(62.2, 47.6, 65.8, 51.2))
    ..addRect(const Rect.fromLTRB(62.2, 53.4, 65.8, 57));

  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..scale(size.width / 72)
      ..translate(-18, -18)
      ..drawPath(_symbol, Paint()..color = Colors.white);
  }

  @override
  bool shouldRepaint(_PinPainter oldDelegate) => false;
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
