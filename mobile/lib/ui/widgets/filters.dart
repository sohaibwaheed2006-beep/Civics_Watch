import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'motion.dart';
import 'origin_menu.dart';

/// A button that opens a menu to pick one value, or "All" (null).
class FilterMenuChip<T extends Object> extends StatelessWidget {
  const FilterMenuChip({
    super.key,
    required this.label,
    required this.value,
    required this.options,
    required this.optionLabel,
    required this.onChanged,
    this.allLabel = 'All',
  });

  final String label;
  final T? value;
  final List<T> options;
  final String Function(T) optionLabel;
  final ValueChanged<T?> onChanged;
  final String allLabel;

  Future<void> _open(BuildContext context) async {
    // Wrapped in a record so "All" can be told apart from closing the menu.
    final picked = await showOriginMenu<(T?,)>(
      context,
      choices: [
        MenuChoice((null,), allLabel, selected: value == null),
        for (final option in options) MenuChoice((option,), optionLabel(option), selected: option == value),
      ],
    );
    if (picked != null && picked.$1 != value) onChanged(picked.$1);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final active = value != null;
    final color = active ? theme.colorScheme.primary : theme.colorScheme.onSurface;
    return Semantics(
      button: true,
      label: active ? '$label: ${optionLabel(value as T)}' : label,
      excludeSemantics: true,
      onTap: () => _open(context),
      child: Material(
        // Opaque, as it also floats on the map.
        color: active
            ? Color.alphaBlend(theme.colorScheme.primary.withValues(alpha: 0.12), theme.colorScheme.surface)
            : theme.colorScheme.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.control),
          side: BorderSide(color: active ? theme.colorScheme.primary : theme.colorScheme.outlineVariant),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => _open(context),
          child: Container(
            constraints: const BoxConstraints(minHeight: 48),
            padding: const EdgeInsets.only(left: 13, right: 7),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  active ? optionLabel(value as T) : label,
                  style: theme.textTheme.labelLarge?.copyWith(color: color),
                ),
                const SizedBox(width: 2),
                Icon(Icons.arrow_drop_down, size: 20, color: color),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A search button that opens into a full-width field, sliding the [filters]
/// out of the way, and folds back when it is closed or left empty.
///
/// [onSearch] gets the text once the user pauses typing.
class SearchFilterBar extends StatefulWidget {
  const SearchFilterBar({super.key, required this.hint, required this.onSearch, this.filters = const []});

  final String hint;
  final ValueChanged<String> onSearch;
  final List<Widget> filters;

  @override
  State<SearchFilterBar> createState() => _SearchFilterBarState();
}

class _SearchFilterBarState extends State<SearchFilterBar> {
  final _text = TextEditingController();
  final _focus = FocusNode();
  Timer? _debounce;
  bool _open = false;
  String _sent = '';

  @override
  void initState() {
    super.initState();
    _focus.addListener(() {
      if (!_focus.hasFocus && _open && _text.text.trim().isEmpty) setState(() => _open = false);
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _text.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _send(String text) {
    _debounce?.cancel();
    if (text.trim() == _sent) return;
    _sent = text.trim();
    widget.onSearch(_sent);
  }

  void _changed(String text) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      if (mounted) _send(text);
    });
  }

  void _expand() {
    setState(() => _open = true);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _focus.requestFocus();
    });
  }

  void _close() {
    _text.clear();
    _send('');
    _focus.unfocus();
    setState(() => _open = false);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    const closed = 48.0;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
      child: LayoutBuilder(
        builder: (context, constraints) => TweenAnimationBuilder<double>(
          tween: Tween(end: _open ? 1 : 0),
          duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 300),
          curve: Curves.easeOutCubic,
          builder: (context, t, _) {
            final full = constraints.maxWidth;
            return SizedBox(
              height: closed,
              child: Row(
                children: [
                  Container(
                    width: closed + (full - closed) * t,
                    height: closed,
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      color: theme.colorScheme.surface,
                      borderRadius: BorderRadius.circular(AppRadius.control),
                      border: Border.all(
                        color: Color.lerp(theme.colorScheme.outlineVariant, theme.colorScheme.primary, t)!,
                        width: 1 + 0.6 * t,
                      ),
                    ),
                    child: t == 0
                        ? IconButton(tooltip: widget.hint, onPressed: _expand, icon: const Icon(Icons.search))
                        // Laid out at its final width, so text never reflows
                        // while the box is growing.
                        : OverflowBox(
                            alignment: Alignment.centerLeft,
                            minWidth: full - 4,
                            maxWidth: full - 4,
                            child: Row(
                              children: [
                                SizedBox(
                                  width: closed - 4,
                                  child: Icon(Icons.search, color: theme.colorScheme.onSurfaceVariant),
                                ),
                                Expanded(
                                  child: TextField(
                                    controller: _text,
                                    focusNode: _focus,
                                    onChanged: _changed,
                                    onSubmitted: _send,
                                    textInputAction: TextInputAction.search,
                                    decoration: InputDecoration(
                                      hintText: widget.hint,
                                      filled: false,
                                      isCollapsed: true,
                                      border: InputBorder.none,
                                      enabledBorder: InputBorder.none,
                                      focusedBorder: InputBorder.none,
                                    ),
                                  ),
                                ),
                                IconButton(tooltip: 'Close search', onPressed: _close, icon: const Icon(Icons.close)),
                              ],
                            ),
                          ),
                  ),
                  if (widget.filters.isNotEmpty && t < 1)
                    Expanded(
                      child: IgnorePointer(
                        ignoring: _open,
                        child: Opacity(
                          opacity: 1 - t,
                          child: SingleChildScrollView(
                            scrollDirection: Axis.horizontal,
                            child: Row(
                              children: [
                                for (final filter in widget.filters)
                                  Padding(padding: const EdgeInsets.only(left: 8), child: filter),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}
