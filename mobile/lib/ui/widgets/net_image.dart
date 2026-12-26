import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_client.dart';
import '../../models/report.dart';
import '../meta.dart';
import '../theme.dart';
import 'common.dart';
import 'motion.dart';
import 'skeleton.dart';

/// A photo from the server. Shows a skeleton until it arrives, then fades in;
/// shows [fallback] when it cannot be loaded.
class NetImage extends StatelessWidget {
  const NetImage(this.url, {super.key, this.fit = BoxFit.cover, this.fallback, this.decodeWidth, this.label});

  final String url;
  final BoxFit fit;
  final Widget? fallback;

  /// Width it is drawn at. Small thumbnails are decoded small, which matters
  /// on phones with little memory.
  final double? decodeWidth;

  /// Read out by screen readers. Null marks the picture as decoration.
  final String? label;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final width = decodeWidth;
    return Image.network(
      context.read<ApiClient>().resolveUrl(url),
      fit: fit,
      cacheWidth: width == null ? null : (width * MediaQuery.devicePixelRatioOf(context)).round(),
      semanticLabel: label,
      excludeFromSemantics: label == null,
      gaplessPlayback: true,
      errorBuilder: (context, error, stack) =>
          fallback ??
          ColoredBox(
            color: theme.colorScheme.surfaceContainer,
            child: Center(child: Icon(Icons.image_not_supported_outlined, color: theme.colorScheme.onSurfaceVariant)),
          ),
      frameBuilder: (context, child, frame, synchronous) {
        if (synchronous) return child;
        return Stack(
          fit: StackFit.passthrough,
          children: [
            if (frame == null)
              const Positioned.fill(
                child: SkeletonPulse(child: SkeletonBox(height: double.infinity)),
              ),
            AnimatedOpacity(
              opacity: frame == null ? 0 : 1,
              duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 240),
              child: child,
            ),
          ],
        );
      },
    );
  }
}

/// A report's first photo with its category icon in the corner, or just the
/// icon when it has no photo (or the photo cannot be loaded).
class ReportThumb extends StatelessWidget {
  const ReportThumb(this.report, {super.key, this.size = 62});
  final Report report;
  final double size;

  @override
  Widget build(BuildContext context) {
    final category = report.category;
    final icon = CategoryIconTile(category, size: size);
    final url = report.coverPhotoUrl;
    if (url == null) return icon;
    return SizedBox.square(
      dimension: size,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned.fill(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.control),
              child: NetImage(url, decodeWidth: size * 1.5, fallback: icon),
            ),
          ),
          Positioned(
            right: -5,
            bottom: -5,
            child: Container(
              width: 24,
              height: 24,
              decoration: BoxDecoration(
                color: category.color,
                shape: BoxShape.circle,
                border: Border.all(color: Theme.of(context).colorScheme.surface, width: 2),
              ),
              child: Icon(category.icon, size: 12, color: Colors.white),
            ),
          ),
        ],
      ),
    );
  }
}
