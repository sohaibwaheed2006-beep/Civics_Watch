import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// The greeting card at the top of a home screen: a photo under the role's
/// colours, with the two things people open the app for.
class HeroCard extends StatelessWidget {
  const HeroCard({
    super.key,
    required this.photo,
    required this.colors,
    required this.accent,
    required this.chip,
    required this.title,
    required this.message,
    required this.actions,
  });

  /// Asset path. Decoration only: text sits on the dark side of the gradient.
  final String photo;

  /// Dark start and end of the gradient laid over the photo.
  final (Color, Color) colors;

  /// Light tint of the same colour, for the small text.
  final Color accent;
  final String chip;
  final String title;
  final String message;
  final List<Widget> actions;

  /// A button on the photo, for the second action.
  static ButtonStyle outlined() => OutlinedButton.styleFrom(
    foregroundColor: Colors.white,
    backgroundColor: Colors.black.withValues(alpha: 0.14),
    side: BorderSide(color: Colors.white.withValues(alpha: 0.6)),
    padding: const EdgeInsets.symmetric(horizontal: 12),
  );

  static ButtonStyle filled(Color ink) => FilledButton.styleFrom(
    backgroundColor: Colors.white,
    foregroundColor: ink,
    padding: const EdgeInsets.symmetric(horizontal: 12),
  );

  @override
  Widget build(BuildContext context) {
    final (start, end) = colors;
    // Two buttons side by side stop fitting when text is turned up.
    final stacked = MediaQuery.textScalerOf(context).scale(10) > 12.5;
    return ClipRRect(
      borderRadius: BorderRadius.circular(AppRadius.hero),
      child: Stack(
        children: [
          Positioned.fill(child: ColoredBox(color: end)),
          Positioned.fill(
            child: Image.asset(photo, fit: BoxFit.cover, alignment: Alignment.bottomCenter, excludeFromSemantics: true),
          ),
          Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [start.withValues(alpha: 0.95), end.withValues(alpha: 0.74)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Align(
                  alignment: Alignment.centerLeft,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.13),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      chip,
                      style: TextStyle(color: accent, fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Semantics(
                  header: true,
                  child: Text(title, style: Theme.of(context).textTheme.headlineSmall?.copyWith(color: Colors.white)),
                ),
                const SizedBox(height: 6),
                Text(message, style: const TextStyle(color: Color(0xFFF1F5F4), fontSize: 14, height: 1.45)),
                const SizedBox(height: 16),
                if (stacked)
                  for (final (i, action) in actions.indexed) ...[if (i > 0) const SizedBox(height: 10), action]
                else
                  Row(
                    children: [
                      for (final (i, action) in actions.indexed) ...[
                        if (i > 0) const SizedBox(width: 10),
                        Expanded(child: action),
                      ],
                    ],
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
