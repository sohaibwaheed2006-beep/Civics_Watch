import 'package:material_ui/material_ui.dart';

import '../../models/paged.dart';
import 'common.dart';
import 'skeleton.dart';

/// An infinitely scrolling, pull-to-refreshable list over a paginated
/// endpoint. Give it a new `key` when its filters change to start over.
class PagedList<T> extends StatefulWidget {
  const PagedList({
    super.key,
    required this.fetch,
    required this.itemBuilder,
    required this.empty,
    this.itemSkeleton = const ReportTileSkeleton(),
    this.padding = const EdgeInsets.fromLTRB(16, 4, 16, 96),
    this.separator = 10,
    this.onLoaded,
  });

  final Future<Paged<T>> Function(int page) fetch;
  final Widget Function(BuildContext context, T item) itemBuilder;
  final Widget empty;

  /// Stands in for one item while the first page loads.
  final Widget itemSkeleton;
  final EdgeInsets padding;
  final double separator;

  /// Called with the total item count after the first page loads.
  final void Function(int total)? onLoaded;

  @override
  State<PagedList<T>> createState() => PagedListState<T>();
}

class PagedListState<T> extends State<PagedList<T>> {
  /// How many items have a skeleton to take over from.
  static const _placeholders = 6;

  final _items = <T>[];
  final _scroll = ScrollController();
  int _page = 0;
  bool _hasNext = true;
  bool _loading = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _loadMore();
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 400) _loadMore();
  }

  Future<void> _loadMore() async {
    if (_loading || !_hasNext) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final next = await widget.fetch(_page + 1);
      if (!mounted) return;
      setState(() {
        _page = next.page;
        _items.addAll(next.items);
        _hasNext = next.hasNext && next.items.isNotEmpty;
      });
      if (_page == 1) widget.onLoaded?.call(next.totalItems);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// Fetches the first page again and swaps it in, keeping the old items on
  /// screen until then.
  Future<void> refresh() async {
    if (_loading) return;
    if (_items.isEmpty) {
      _page = 0;
      _hasNext = true;
      return _loadMore();
    }
    try {
      final first = await widget.fetch(1);
      if (!mounted) return;
      setState(() {
        _items
          ..clear()
          ..addAll(first.items);
        _page = first.page;
        _hasNext = first.hasNext && first.items.isNotEmpty;
        _error = null;
      });
      widget.onLoaded?.call(first.totalItems);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final waiting = _items.isEmpty && _loading;
    final int count;
    if (_items.isNotEmpty) {
      count = _items.length + 1;
    } else {
      count = waiting ? _placeholders : 1;
    }

    return RefreshIndicator(
      onRefresh: refresh,
      child: ListView.separated(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: widget.padding,
        itemCount: count,
        separatorBuilder: (_, _) => SizedBox(height: widget.separator),
        itemBuilder: (context, i) {
          if (waiting) return SkeletonPulse(child: widget.itemSkeleton);
          if (_items.isEmpty) return _error != null ? ErrorView(error: _error!, onRetry: refresh) : widget.empty;
          if (i == _items.length) return _footer();
          final item = widget.itemBuilder(context, _items[i]);
          if (i >= _placeholders) return item;
          return SkeletonHandoff(
            delay: Duration(milliseconds: 35 * i),
            skeleton: widget.itemSkeleton,
            child: item,
          );
        },
      ),
    );
  }

  Widget _footer() {
    if (_loading) return SkeletonPulse(child: widget.itemSkeleton);
    if (_error == null) return const SizedBox.shrink();
    return Center(
      child: TextButton.icon(
        onPressed: _loadMore,
        icon: const Icon(Icons.refresh),
        label: const Text('Could not load more. Try again'),
      ),
    );
  }
}
