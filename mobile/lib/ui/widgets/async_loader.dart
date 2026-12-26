import 'package:material_ui/material_ui.dart';

import 'common.dart';
import 'motion.dart';
import 'skeleton.dart';

/// Loads data once, shows a skeleton or an error with a retry button, then
/// hands the data and a `reload` callback to [builder]. Reloads keep showing
/// the old data until the new data arrives (good for pull-to-refresh).
class AsyncLoader<T> extends StatefulWidget {
  const AsyncLoader({
    super.key,
    required this.load,
    required this.builder,
    this.skeleton = const PageSkeleton(),
    this.errorTitle = 'Something went wrong',
  });

  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;

  /// Shaped like the content, so the hand-over does not jump.
  final Widget skeleton;
  final String errorTitle;

  @override
  State<AsyncLoader<T>> createState() => AsyncLoaderState<T>();
}

class AsyncLoaderState<T> extends State<AsyncLoader<T>> {
  late T _data;
  bool _hasData = false;
  Object? _error;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    reload();
  }

  Future<void> reload() async {
    final generation = ++_generation;
    if (mounted && !_hasData) setState(() => _error = null);
    try {
      final data = await widget.load();
      if (!mounted || generation != _generation) return;
      setState(() {
        _data = data;
        _hasData = true;
        _error = null;
      });
    } catch (e) {
      if (!mounted || generation != _generation) return;
      if (_hasData) {
        // Keep showing the previous data; tell the user the refresh failed.
        showError(context, e);
      } else {
        setState(() => _error = e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final Widget child;
    if (_hasData) {
      child = KeyedSubtree(key: const ValueKey('data'), child: widget.builder(context, _data, reload));
    } else if (_error != null) {
      child = KeyedSubtree(
        key: const ValueKey('error'),
        child: ErrorView(error: _error!, title: widget.errorTitle, onRetry: reload),
      );
    } else {
      child = KeyedSubtree(key: const ValueKey('skeleton'), child: widget.skeleton);
    }
    return AnimatedSwitcher(
      duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 280),
      switchInCurve: Curves.easeOut,
      switchOutCurve: Curves.easeIn,
      layoutBuilder: (current, previous) => Stack(
        fit: StackFit.passthrough,
        alignment: Alignment.topCenter,
        children: [
          for (final old in previous) ExcludeSemantics(child: IgnorePointer(child: old)),
          ?current,
        ],
      ),
      child: child,
    );
  }
}
