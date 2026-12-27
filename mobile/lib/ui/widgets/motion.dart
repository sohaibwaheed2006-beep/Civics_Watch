// The small movements of buttons and tabs. All of them respect "Remove
// animations" of the phone.

import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

/// True when the phone asks apps to cut animation ("Remove animations").
bool reduceMotion(BuildContext context) => MediaQuery.disableAnimationsOf(context);

/// Moves [indicator] between equal slots. The leading edge arrives first and
/// the trailing edge catches up, so it stretches along the way and settles.
class GlidingSlot extends StatefulWidget {
  const GlidingSlot({super.key, required this.count, required this.index, required this.indicator});

  final int count;

  /// The slot to sit in, or -1 to hide.
  final int index;
  final Widget indicator;

  @override
  State<GlidingSlot> createState() => _GlidingSlotState();
}

class _GlidingSlotState extends State<GlidingSlot> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 380), value: 1);
  late double _fromLeft = widget.index.toDouble();
  late double _fromRight = widget.index + 1.0;

  static const _lead = Interval(0, 0.7, curve: Curves.easeOutCubic);
  static const _trail = Interval(0.12, 1, curve: Curves.easeOutCubic);

  /// Where both edges are right now, on the way to slot [target].
  (double, double) _edges(double target) {
    final right = target > _fromLeft;
    double at(double from, double to, Curve curve) => from + (to - from) * curve.transform(_controller.value);
    return (at(_fromLeft, target, right ? _trail : _lead), at(_fromRight, target + 1, right ? _lead : _trail));
  }

  @override
  void didUpdateWidget(GlidingSlot old) {
    super.didUpdateWidget(old);
    if (old.index == widget.index) return;
    if (old.index < 0 || widget.index < 0 || reduceMotion(context)) {
      _controller.value = 1;
      _fromLeft = widget.index.toDouble();
      _fromRight = widget.index + 1.0;
      return;
    }
    // Start from wherever it is now, so quick taps do not make it jump.
    final (left, right) = _edges(old.index.toDouble());
    _fromLeft = left;
    _fromRight = right;
    _controller.forward(from: 0);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.index < 0) return const SizedBox.shrink();
    return LayoutBuilder(
      builder: (context, constraints) {
        final slot = constraints.maxWidth / widget.count;
        return AnimatedBuilder(
          animation: _controller,
          child: widget.indicator,
          builder: (context, child) {
            final (left, right) = _edges(widget.index.toDouble());
            return Stack(
              children: [
                PositionedDirectional(
                  start: left * slot,
                  width: math.max(0, (right - left) * slot),
                  top: 0,
                  bottom: 0,
                  child: child!,
                ),
              ],
            );
          },
        );
      },
    );
  }
}

/// The main button on a screen leans towards the finger while it is pressed
/// and springs back when let go.
class Magnetic extends StatefulWidget {
  const Magnetic({super.key, required this.child, this.reach = 7});
  final Widget child;

  /// The furthest it moves, in logical pixels.
  final double reach;

  @override
  State<Magnetic> createState() => MagneticState();
}

class MagneticState extends State<Magnetic> with SingleTickerProviderStateMixin {
  late final AnimationController _back = AnimationController(vsync: this, duration: const Duration(milliseconds: 520))
    ..addListener(() => setState(() => offset = _released * (1 - Curves.elasticOut.transform(_back.value))));

  @visibleForTesting
  Offset offset = Offset.zero;
  Offset _released = Offset.zero;

  void _follow(PointerEvent event) {
    if (reduceMotion(context)) return;
    final size = context.size;
    if (size == null || size.isEmpty) return;
    _back.stop();
    final dx = ((event.localPosition.dx / size.width) * 2 - 1).clamp(-1.0, 1.0);
    final dy = ((event.localPosition.dy / size.height) * 2 - 1).clamp(-1.0, 1.0);
    setState(() => offset = Offset(dx * widget.reach, dy * widget.reach * 0.6));
  }

  void _release(PointerEvent _) {
    if (offset == Offset.zero) return;
    _released = offset;
    _back.forward(from: 0);
  }

  @override
  void dispose() {
    _back.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Listener(
    onPointerDown: _follow,
    onPointerMove: _follow,
    onPointerUp: _release,
    onPointerCancel: _release,
    child: Transform.translate(offset: offset, child: widget.child),
  );
}
