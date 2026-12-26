import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'motion.dart';

/// On/off switch. The thumb stretches while pressed and on the way over, then
/// squashes against the far side as it lands.
class SquashSwitch extends StatefulWidget {
  const SquashSwitch({super.key, required this.value, required this.onChanged, required this.label});

  final bool value;

  /// Null disables the switch.
  final ValueChanged<bool>? onChanged;

  /// Read out by screen readers.
  final String label;

  @override
  State<SquashSwitch> createState() => _SquashSwitchState();
}

class _SquashSwitchState extends State<SquashSwitch> with TickerProviderStateMixin {
  /// Runs 0 to 1 each time the switch flips, in either direction.
  late final _flip = AnimationController(vsync: this, duration: const Duration(milliseconds: 420), value: 1);
  late final _press = AnimationController(vsync: this, duration: const Duration(milliseconds: 120));

  static const _width = 54.0;
  static const _height = 32.0;
  static const _thumb = 24.0;
  static const _pad = (_height - _thumb) / 2;

  @override
  void didUpdateWidget(SquashSwitch old) {
    super.didUpdateWidget(old);
    if (old.value != widget.value && !reduceMotion(context)) _flip.forward(from: 0);
  }

  @override
  void dispose() {
    _flip.dispose();
    _press.dispose();
    super.dispose();
  }

  void _toggle() {
    HapticFeedback.selectionClick();
    widget.onChanged?.call(!widget.value);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final enabled = widget.onChanged != null;

    return Semantics(
      toggled: widget.value,
      enabled: enabled,
      label: widget.label,
      onTap: enabled ? _toggle : null,
      child: GestureDetector(
        excludeFromSemantics: true,
        behavior: HitTestBehavior.opaque,
        onTapDown: enabled ? (_) => _press.forward() : null,
        onTapCancel: enabled ? () => _press.reverse() : null,
        onTapUp: enabled ? (_) => _press.reverse() : null,
        onTap: enabled ? _toggle : null,
        child: SizedBox(
          width: _width + 4,
          height: 48,
          child: Center(
            child: Opacity(
              opacity: enabled ? 1 : 0.5,
              child: AnimatedBuilder(
                animation: Listenable.merge([_flip, _press]),
                builder: (context, _) {
                  final moved = const Interval(0, 0.62, curve: Curves.easeInOutCubic).transform(_flip.value);
                  final on = widget.value ? moved : 1 - moved;
                  final flying = math.sin(math.pi * moved);
                  final landing = math.sin(math.pi * const Interval(0.55, 1).transform(_flip.value));
                  final width = _thumb + 9 * flying + 5 * _press.value - 5 * landing;
                  final height = _thumb - 4 * flying + 3 * landing;
                  final left = _pad + (_width - 2 * _pad - width) * on;
                  return Container(
                    width: _width,
                    height: _height,
                    decoration: BoxDecoration(
                      color: Color.lerp(theme.colorScheme.outline, theme.colorScheme.primary, on),
                      borderRadius: BorderRadius.circular(_height / 2),
                    ),
                    child: Stack(
                      children: [
                        Positioned(
                          left: left,
                          top: (_height - height) / 2,
                          width: width,
                          height: height,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              color: on > 0.5 ? theme.colorScheme.onPrimary : Colors.white,
                              borderRadius: BorderRadius.circular(_thumb / 2),
                              boxShadow: const [
                                BoxShadow(color: Color(0x33000000), blurRadius: 3, offset: Offset(0, 1)),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// A labelled row with a switch at the end. The whole row can be tapped.
class SwitchRow extends StatelessWidget {
  const SwitchRow({super.key, required this.title, this.subtitle, required this.value, required this.onChanged});

  final String title;
  final String? subtitle;
  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return GestureDetector(
      excludeFromSemantics: true,
      behavior: HitTestBehavior.opaque,
      onTap: onChanged == null ? null : () => onChanged!(!value),
      child: Row(
        children: [
          Expanded(
            child: ExcludeSemantics(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                  if (subtitle != null)
                    Text(
                      subtitle!,
                      style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(width: 12),
          SquashSwitch(value: value, onChanged: onChanged, label: subtitle == null ? title : '$title. $subtitle'),
        ],
      ),
    );
  }
}
