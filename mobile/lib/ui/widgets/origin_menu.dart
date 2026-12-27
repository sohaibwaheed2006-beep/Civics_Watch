// A menu that grows out of the button that opened it.

import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'motion.dart';

class MenuChoice<T> {
  const MenuChoice(this.value, this.label, {this.icon, this.selected = false, this.danger = false});
  final T value;
  final String label;
  final IconData? icon;
  final bool selected;
  final bool danger;
}

/// Opens a menu next to the widget that owns [anchor]. It grows out of that
/// widget, on whichever side there is room, and shrinks back into it.
Future<T?> showOriginMenu<T>(BuildContext anchor, {required List<MenuChoice<T>> choices}) {
  final navigator = Navigator.of(anchor, rootNavigator: true);
  final box = anchor.findRenderObject()! as RenderBox;
  final overlay = navigator.overlay!.context.findRenderObject()! as RenderBox;
  final rect = box.localToGlobal(Offset.zero, ancestor: overlay) & box.size;
  return navigator.push(
    _OriginMenuRoute<T>(
      anchor: rect,
      choices: choices,
      still: reduceMotion(anchor),
      label: MaterialLocalizations.of(anchor).modalBarrierDismissLabel,
    ),
  );
}

class _OriginMenuRoute<T> extends PopupRoute<T> {
  _OriginMenuRoute({required this.anchor, required this.choices, required this.still, required this.label});

  final Rect anchor;
  final List<MenuChoice<T>> choices;
  final bool still;
  final String label;

  @override
  Color? get barrierColor => null;
  @override
  bool get barrierDismissible => true;
  @override
  String? get barrierLabel => label;
  @override
  Duration get transitionDuration => still ? Duration.zero : const Duration(milliseconds: 220);
  @override
  Duration get reverseTransitionDuration => still ? Duration.zero : const Duration(milliseconds: 130);

  @override
  Widget buildPage(BuildContext context, Animation<double> animation, Animation<double> secondary) {
    final theme = Theme.of(context);
    final padding = MediaQuery.viewPaddingOf(context);
    const gap = 6.0, margin = 12.0, itemHeight = 48.0, inset = 6.0;

    return LayoutBuilder(
      builder: (context, constraints) {
        final screen = constraints.biggest;
        final width = math.min(math.max(anchor.width, 220.0), screen.width - margin * 2);
        final left = anchor.left.clamp(margin, math.max(margin, screen.width - width - margin)).toDouble();
        final wanted = choices.length * itemHeight + inset * 2;
        final below = screen.height - padding.bottom - anchor.bottom - gap - margin;
        final above = anchor.top - padding.top - gap - margin;
        final opensDown = below >= wanted || below >= above;

        // The point of the menu nearest the middle of the button.
        final originX = ((anchor.center.dx - left) / width * 2 - 1).clamp(-1.0, 1.0).toDouble();

        return Stack(
          children: [
            Positioned(
              left: left,
              width: width,
              top: opensDown ? anchor.bottom + gap : null,
              bottom: opensDown ? null : screen.height - anchor.top + gap,
              child: FadeTransition(
                opacity: CurvedAnimation(parent: animation, curve: const Interval(0, 0.6)),
                child: ScaleTransition(
                  alignment: Alignment(originX, opensDown ? -1 : 1),
                  scale: Tween(begin: 0.72, end: 1.0).animate(
                    CurvedAnimation(parent: animation, curve: Curves.easeOutCubic, reverseCurve: Curves.easeInCubic),
                  ),
                  child: Material(
                    color: theme.colorScheme.surface,
                    elevation: 8,
                    shadowColor: const Color(0x66002018),
                    clipBehavior: Clip.antiAlias,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                      side: BorderSide(color: theme.colorScheme.outlineVariant),
                    ),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(maxHeight: math.max(120, opensDown ? below : above)),
                      child: SingleChildScrollView(
                        padding: const EdgeInsets.symmetric(vertical: inset),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            for (final choice in choices)
                              _MenuRow(
                                label: choice.label,
                                icon: choice.icon,
                                selected: choice.selected,
                                danger: choice.danger,
                                onTap: () => Navigator.pop(context, choice.value),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}

class _MenuRow extends StatelessWidget {
  const _MenuRow({
    required this.label,
    required this.icon,
    required this.selected,
    required this.danger,
    required this.onTap,
  });

  final String label;
  final IconData? icon;
  final bool selected;
  final bool danger;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = danger ? Tone.of(context, AppColors.rose).text : theme.colorScheme.onSurface;
    return Semantics(
      button: true,
      selected: selected,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            child: Row(
              children: [
                if (icon != null) ...[Icon(icon, size: 20, color: color), const SizedBox(width: 10)],
                Expanded(
                  child: Text(
                    label,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: color,
                      fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                    ),
                  ),
                ),
                if (selected) Icon(Icons.check, size: 20, color: theme.colorScheme.primary),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
