import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../models/paged.dart';
import '../../state/emergency_state.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/skeleton.dart';

/// A list inside a longer page. It loads again after every change in the
/// emergency section and, with [every], by itself.
class LiveList<T> extends StatefulWidget {
  const LiveList({
    super.key,
    required this.fetch,
    required this.builder,
    this.step = 5,
    this.every,
    this.quiet = false,
    this.errorTitle = 'Something went wrong',
  });

  /// Asks for the first [count] items.
  final Future<Paged<T>> Function(int count) fetch;

  /// `more` is a button for the next items, or null when all are there.
  final Widget Function(BuildContext context, Paged<T> page, Widget? more) builder;

  /// How many items come at first, and with every tap on "Show more".
  final int step;

  /// How long to wait before asking again.
  final Duration Function(Paged<T> page)? every;

  /// Shows nothing while loading or after an error. For lists nobody waits for.
  final bool quiet;
  final String errorTitle;

  @override
  State<LiveList<T>> createState() => _LiveListState<T>();
}

class _LiveListState<T> extends State<LiveList<T>> {
  /// The most the server gives in one answer.
  static const _limit = 100;

  late final EmergencyState _state = context.read<EmergencyState>();
  late int _version;
  late int _count = widget.step;
  Paged<T>? _page;
  Object? _error;
  bool _busy = false;
  int _generation = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _version = _state.version;
    _state.addListener(_onState);
    _load();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _state.removeListener(_onState);
    super.dispose();
  }

  void _onState() {
    if (_state.version == _version) return;
    _version = _state.version;
    _load();
  }

  Future<void> _load() async {
    final generation = ++_generation;
    _timer?.cancel();
    if (_error != null && _page == null) setState(() => _error = null);
    try {
      final page = await widget.fetch(_count);
      if (!mounted || generation != _generation) return;
      setState(() {
        _page = page;
        _error = null;
        _busy = false;
      });
    } catch (e) {
      if (!mounted || generation != _generation) return;
      setState(() {
        _error = e;
        _busy = false;
      });
    }
    _schedule();
  }

  void _schedule() {
    final page = _page;
    if (page == null || widget.every == null) return;
    _timer = Timer(widget.every!(page), () {
      final app = WidgetsBinding.instance.lifecycleState;
      final hidden = app == AppLifecycleState.paused || app == AppLifecycleState.hidden;
      // On another tab, or in the background: look again later.
      hidden || !TickerMode.valuesOf(context).enabled ? _schedule() : _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final page = _page;
    if (page == null) {
      if (widget.quiet) return const SizedBox.shrink();
      if (_error != null) return ErrorView(title: widget.errorTitle, error: _error!, onRetry: _load);
      return const SkeletonPulse(
        child: Column(children: [ReportTileSkeleton(), SizedBox(height: 10), ReportTileSkeleton()]),
      );
    }
    final hasMore = page.totalItems > page.items.length && _count < _limit;
    return widget.builder(
      context,
      page,
      !hasMore
          ? null
          : OutlinedButton(
              onPressed: _busy
                  ? null
                  : () {
                      setState(() => _busy = true);
                      _count = (_count + widget.step).clamp(1, _limit);
                      _load();
                    },
              child: Text(_busy ? 'Loading…' : 'Show more'),
            ),
    );
  }
}
