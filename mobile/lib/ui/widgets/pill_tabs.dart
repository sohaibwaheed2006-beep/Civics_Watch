// Tabs in a row with a marker that glides to the chosen one.

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'motion.dart';

class PillTab<T> {
  const PillTab(this.value, this.label, {this.count});
  final T value;
  final String label;
  final int? count;
}

/// Pick one of a few options. The highlight glides to the chosen one.
///
/// Slots are equal. When they would get narrower than [minSlot] the row
/// scrolls sideways instead of squeezing its labels.
class PillTabs<T> extends StatefulWidget {
  const PillTabs({super.key, required this.tabs, required this.selected, required this.onChanged, this.minSlot = 64});

  final List<PillTab<T>> tabs;

  /// Whether a value is the chosen one. None may be chosen yet.
  final bool Function(T value) selected;

  /// Null disables the control.
  final ValueChanged<T>? onChanged;
  final double minSlot;

  @override
  State<PillTabs<T>> createState() => _PillTabsState<T>();
}

class _PillTabsState<T> extends State<PillTabs<T>> {
  final _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _pick(int index) {
    final tab = widget.tabs[index];
    if (widget.selected(tab.value)) return;
    HapticFeedback.selectionClick();
    widget.onChanged!(tab.value);
    if (!_scroll.hasClients) return;
    // Bring the neighbours of the chosen tab into view too.
    final position = _scroll.position;
    final slot = widget.minSlot;
    final target = (slot * (index + 0.5) - position.viewportDimension / 2)
        .clamp(0.0, position.maxScrollExtent)
        .toDouble();
    reduceMotion(context)
        ? _scroll.jumpTo(target)
        : _scroll.animateTo(target, duration: const Duration(milliseconds: 260), curve: Curves.easeOutCubic);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final selected = widget.tabs.indexWhere((t) => widget.selected(t.value));
    final enabled = widget.onChanged != null;

    final row = Stack(
      children: [
        Positioned.fill(
          child: GlidingSlot(
            count: widget.tabs.length,
            index: selected,
            indicator: DecoratedBox(
              decoration: BoxDecoration(
                color: theme.colorScheme.primary.withValues(alpha: dark ? 0.24 : 0.14),
                borderRadius: BorderRadius.circular(9),
              ),
            ),
          ),
        ),
        Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var i = 0; i < widget.tabs.length; i++)
              Expanded(
                child: _Tab(
                  label: widget.tabs[i].label,
                  count: widget.tabs[i].count,
                  selected: i == selected,
                  onTap: enabled ? () => _pick(i) : null,
                ),
              ),
          ],
        ),
      ],
    );

    return Container(
      height: 48,
      padding: const EdgeInsets.all(3),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(AppRadius.control),
        border: Border.all(color: theme.colorScheme.outlineVariant),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final needed = widget.minSlot * widget.tabs.length;
          if (needed <= constraints.maxWidth) return row;
          return SingleChildScrollView(
            controller: _scroll,
            scrollDirection: Axis.horizontal,
            child: SizedBox(width: needed, child: row),
          );
        },
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({required this.label, required this.count, required this.selected, required this.onTap});
  final String label;
  final int? count;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final color = selected ? (dark ? AppColors.tealLight : AppColors.tealDark) : theme.colorScheme.onSurfaceVariant;
    return Semantics(
      button: true,
      selected: selected,
      inMutuallyExclusiveGroup: true,
      label: count == null ? label : '$label, $count',
      excludeSemantics: true,
      onTap: onTap,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 6),
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                count == null ? label : '$label ($count)',
                maxLines: 1,
                style: theme.textTheme.labelLarge?.copyWith(fontSize: 14, color: color),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
