import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'motion.dart';

/// Grey stand-ins shaped like the content that is on its way. They breathe
/// slowly unless the phone asks for less motion.
class SkeletonPulse extends StatefulWidget {
  const SkeletonPulse({super.key, required this.child});
  final Widget child;

  @override
  State<SkeletonPulse> createState() => _SkeletonPulseState();
}

class _SkeletonPulseState extends State<SkeletonPulse> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));
  late final _opacity = Tween(
    begin: 1.0,
    end: 0.55,
  ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeInOut));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (reduceMotion(context)) {
      _controller.stop();
    } else if (!_controller.isAnimating) {
      _controller.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Loading',
    excludeSemantics: true,
    child: FadeTransition(opacity: _opacity, child: widget.child),
  );
}

class SkeletonBox extends StatelessWidget {
  const SkeletonBox({super.key, this.width, this.height = 14, this.radius = 6});
  final double? width;
  final double height;
  final double radius;

  @override
  Widget build(BuildContext context) => Container(
    width: width,
    height: height,
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerHighest,
      borderRadius: BorderRadius.circular(radius),
    ),
  );
}

/// Same shape as a `ReportTile`.
class ReportTileSkeleton extends StatelessWidget {
  const ReportTileSkeleton({super.key});

  @override
  Widget build(BuildContext context) => const Card(
    child: Padding(
      padding: EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SkeletonBox(width: 62, height: 62, radius: AppRadius.control),
          SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(height: 2),
                FractionallySizedBox(widthFactor: 0.9, child: SkeletonBox(height: 15)),
                SizedBox(height: 8),
                FractionallySizedBox(widthFactor: 0.6, child: SkeletonBox(height: 12)),
                SizedBox(height: 11),
                Row(
                  children: [
                    SkeletonBox(width: 84, height: 21, radius: 11),
                    SizedBox(width: 6),
                    SkeletonBox(width: 62, height: 21, radius: 11),
                  ],
                ),
                SizedBox(height: 11),
                SkeletonBox(width: 76, height: 12),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class ReportListSkeleton extends StatelessWidget {
  const ReportListSkeleton({super.key, this.count = 5, this.gap = 10});
  final int count;
  final double gap;

  @override
  Widget build(BuildContext context) => SkeletonPulse(
    child: Column(
      children: [
        for (var i = 0; i < count; i++) ...[if (i > 0) SizedBox(height: gap), const ReportTileSkeleton()],
      ],
    ),
  );
}

/// A page of cards, for screens that load everything at once.
class PageSkeleton extends StatelessWidget {
  const PageSkeleton({super.key, this.hero = false});

  /// Starts with a greeting card and four numbers, as the home screens do.
  final bool hero;

  @override
  Widget build(BuildContext context) => SkeletonPulse(
    child: ListView(
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      children: [
        if (hero) ...[
          const SkeletonBox(height: 228, radius: AppRadius.hero),
          const SizedBox(height: 16),
          const Row(
            children: [
              Expanded(child: SkeletonBox(height: 78, radius: AppRadius.card)),
              SizedBox(width: 10),
              Expanded(child: SkeletonBox(height: 78, radius: AppRadius.card)),
            ],
          ),
          const SizedBox(height: 10),
          const Row(
            children: [
              Expanded(child: SkeletonBox(height: 78, radius: AppRadius.card)),
              SizedBox(width: 10),
              Expanded(child: SkeletonBox(height: 78, radius: AppRadius.card)),
            ],
          ),
        ] else
          const SkeletonBox(height: 200, radius: AppRadius.card),
        const SizedBox(height: 14),
        const SkeletonBox(height: 180, radius: AppRadius.card),
      ],
    ),
  );
}

/// Hands one skeleton over to the thing it stood in for: the stand-in fades
/// out in place while the content fades in on top, so nothing jumps.
class SkeletonHandoff extends StatefulWidget {
  const SkeletonHandoff({super.key, required this.skeleton, required this.child, this.delay = Duration.zero});
  final Widget skeleton;
  final Widget child;
  final Duration delay;

  @override
  State<SkeletonHandoff> createState() => _SkeletonHandoffState();
}

class _SkeletonHandoffState extends State<SkeletonHandoff> with SingleTickerProviderStateMixin {
  static const _fade = Duration(milliseconds: 260);
  late final _controller = AnimationController(vsync: this, duration: _fade + widget.delay);
  late final _progress = CurvedAnimation(
    parent: _controller,
    curve: Interval(widget.delay.inMicroseconds / (_fade + widget.delay).inMicroseconds, 1, curve: Curves.easeOut),
  );
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (reduceMotion(context)) {
      _controller.value = 1;
    } else {
      _controller.forward();
    }
  }

  @override
  void dispose() {
    _progress.dispose();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _controller,
    child: widget.child,
    builder: (context, child) => Stack(
      children: [
        if (_controller.value < 1)
          Positioned.fill(
            child: ExcludeSemantics(
              child: Opacity(
                opacity: 1 - _progress.value,
                child: ClipRect(
                  child: OverflowBox(
                    alignment: Alignment.topCenter,
                    minHeight: 0,
                    maxHeight: double.infinity,
                    child: widget.skeleton,
                  ),
                ),
              ),
            ),
          ),
        Opacity(opacity: _progress.value, child: child),
      ],
    ),
  );
}
