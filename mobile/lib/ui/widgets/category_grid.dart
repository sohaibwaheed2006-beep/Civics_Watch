import 'package:material_ui/material_ui.dart';

import '../../models/report.dart';
import '../meta.dart';
import '../theme.dart';
import 'common.dart';

/// The kinds of problem as photo tiles. Tapping one starts a report of that
/// kind.
class CategoryPhotoGrid extends StatelessWidget {
  const CategoryPhotoGrid({super.key, required this.categories, required this.onTap});

  final List<ReportCategory> categories;
  final ValueChanged<ReportCategory> onTap;

  @override
  Widget build(BuildContext context) => _Grid(
    // Three to a row; two when text is turned up, so names still fit.
    columns: (width, scale) => width > 560 ? 6 : (scale > 1.2 ? 2 : 3),
    children: [for (final c in categories) _PhotoTile(category: c, onTap: () => onTap(c))],
  );
}

/// Picks one kind of problem, with what belongs under it.
class CategoryPicker extends StatelessWidget {
  const CategoryPicker({super.key, required this.selected, required this.onChanged});

  final ReportCategory? selected;
  final ValueChanged<ReportCategory> onChanged;

  @override
  Widget build(BuildContext context) => _Grid(
    columns: (width, scale) => width > 560 ? 4 : (scale > 1.2 || width < 280 ? 1 : 2),
    children: [
      for (final c in ReportCategory.values) _Choice(category: c, selected: c == selected, onTap: () => onChanged(c)),
    ],
  );
}

/// Equal columns with rows as tall as their tallest tile.
class _Grid extends StatelessWidget {
  const _Grid({required this.columns, required this.children});
  final int Function(double width, double textScale) columns;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final scale = MediaQuery.textScalerOf(context).scale(10) / 10;
    return LayoutBuilder(
      builder: (context, constraints) {
        final perRow = columns(constraints.maxWidth, scale);
        return Column(
          children: [
            for (var i = 0; i < children.length; i += perRow) ...[
              if (i > 0) const SizedBox(height: 10),
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (var c = 0; c < perRow; c++) ...[
                      if (c > 0) const SizedBox(width: 10),
                      Expanded(child: i + c < children.length ? children[i + c] : const SizedBox()),
                    ],
                  ],
                ),
              ),
            ],
          ],
        );
      },
    );
  }
}

class _PhotoTile extends StatelessWidget {
  const _PhotoTile({required this.category, required this.onTap});
  final ReportCategory category;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Semantics(
      button: true,
      label: 'Report ${category.label}',
      excludeSemantics: true,
      onTap: onTap,
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // The icon sits on the edge of the photo.
              SizedBox(
                height: 82,
                child: Stack(
                  alignment: Alignment.bottomCenter,
                  children: [
                    Positioned.fill(
                      bottom: 16,
                      child: Image.asset(category.photo, fit: BoxFit.cover, excludeFromSemantics: true),
                    ),
                    Container(
                      width: 34,
                      height: 34,
                      decoration: BoxDecoration(
                        color: category.color,
                        shape: BoxShape.circle,
                        border: Border.all(color: theme.colorScheme.surface, width: 2.5),
                      ),
                      child: Icon(category.icon, size: 17, color: Colors.white),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(6, 6, 6, 11),
                child: Text(
                  category.shortLabel,
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.labelMedium?.copyWith(fontWeight: FontWeight.w600, height: 1.25),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Choice extends StatelessWidget {
  const _Choice({required this.category, required this.selected, required this.onTap});
  final ReportCategory category;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    return Semantics(
      button: true,
      selected: selected,
      label: '${category.label}. ${category.description}',
      excludeSemantics: true,
      onTap: onTap,
      child: Material(
        color: selected ? scheme.primary.withValues(alpha: 0.08) : scheme.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.control),
          side: BorderSide(color: selected ? scheme.primary : scheme.outlineVariant, width: selected ? 1.6 : 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    CategoryIconTile(category, size: 34),
                    if (selected) Icon(Icons.check_circle, size: 20, color: scheme.primary),
                  ],
                ),
                const SizedBox(height: 8),
                Text(category.label, style: theme.textTheme.labelLarge?.copyWith(fontSize: 13.5, height: 1.25)),
                const SizedBox(height: 3),
                Text(
                  category.description,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(fontSize: 12, height: 1.3, color: scheme.onSurfaceVariant),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
