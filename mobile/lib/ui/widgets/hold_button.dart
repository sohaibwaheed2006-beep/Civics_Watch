import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// [sos] is filled with red from the start: the one button to find in a hurry.
enum HoldTone { danger, primary, sos }

enum _Phase { idle, holding, hint, armed }

/// Hold to confirm, for things that are hard to undo. The button fills while
/// it is held; letting go early cancels and says what to do.
///
/// A screen reader cannot hold, so its double tap asks for a second one.
class HoldButton extends StatefulWidget {
  const HoldButton({
    super.key,
    required this.label,
    required this.onConfirm,
    this.icon,
    this.tone = HoldTone.danger,
    this.holdingLabel = 'Keep holding…',
    this.duration = const Duration(milliseconds: 1100),
    this.busy = false,
    this.canStart,
  });

  final String label;
  final String holdingLabel;
  final IconData? icon;
  final HoldTone tone;
  final Duration duration;
  final bool busy;

  /// Asked before a hold begins. False stops it, for a form that is not filled
  /// in yet and now shows what is missing.
  final bool Function()? canStart;

  /// Null disables the button.
  final VoidCallback? onConfirm;

  @override
  State<HoldButton> createState() => _HoldButtonState();
}

class _HoldButtonState extends State<HoldButton> with SingleTickerProviderStateMixin {
  late final _fill =
      AnimationController(vsync: this, duration: widget.duration, reverseDuration: const Duration(milliseconds: 220))
        ..addStatusListener((status) {
          if (status == AnimationStatus.completed && _phase == _Phase.holding) _confirm();
        });
  _Phase _phase = _Phase.idle;
  Timer? _hint;

  bool get _enabled => widget.onConfirm != null && !widget.busy;

  @override
  void dispose() {
    _hint?.cancel();
    _fill.dispose();
    super.dispose();
  }

  void _confirm() {
    _hint?.cancel();
    HapticFeedback.mediumImpact();
    setState(() => _phase = _Phase.idle);
    _fill.value = 0;
    widget.onConfirm?.call();
  }

  void _start() {
    if (!_enabled || !_mayStart()) return;
    _hint?.cancel();
    HapticFeedback.selectionClick();
    setState(() => _phase = _Phase.holding);
    _fill.forward(from: 0);
  }

  bool _mayStart() => widget.canStart?.call() ?? true;

  void _cancel() {
    if (_phase != _Phase.holding) return;
    _fill.reverse();
    _show(_Phase.hint, const Duration(milliseconds: 2200));
  }

  void _show(_Phase phase, Duration time) {
    setState(() => _phase = phase);
    _hint?.cancel();
    _hint = Timer(time, () {
      if (mounted) setState(() => _phase = _Phase.idle);
    });
  }

  /// Screen readers and switch access send an action, not a press.
  void _activate() {
    if (!_enabled || !_mayStart()) return;
    if (_phase == _Phase.armed) {
      _confirm();
    } else {
      _show(_Phase.armed, const Duration(seconds: 6));
    }
  }

  String get _text => switch (_phase) {
    _Phase.idle => widget.label,
    _Phase.holding => widget.holdingLabel,
    _Phase.hint => 'Press and hold to confirm',
    _Phase.armed => 'Activate again to confirm',
  };

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final sos = widget.tone == HoldTone.sos;
    final fill = switch (widget.tone) {
      HoldTone.danger => const Color(0xFFC8193F),
      HoldTone.primary => const Color(0xFF0B857A),
      HoldTone.sos => const Color(0xFF7F0F2A),
    };
    final tone = sos
        ? const Tone(background: Color(0xFFC8193F), border: Color(0xFFC8193F), text: Colors.white)
        : Tone.of(context, widget.tone == HoldTone.danger ? AppColors.rose : AppColors.teal);
    final radius = BorderRadius.circular(AppRadius.control);

    Widget content(Color color) => Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (widget.busy)
            SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2, color: color))
          else if (widget.icon != null)
            Icon(widget.icon, size: 20, color: color),
          if (widget.busy || widget.icon != null) const SizedBox(width: 8),
          Flexible(
            child: Text(
              _text,
              textAlign: TextAlign.center,
              style: theme.textTheme.labelLarge?.copyWith(fontSize: 15, color: color),
            ),
          ),
        ],
      ),
    );

    return Semantics(
      button: true,
      enabled: _enabled,
      liveRegion: _phase == _Phase.armed,
      label: _text,
      hint: _phase == _Phase.idle ? 'Asks you to confirm' : null,
      excludeSemantics: true,
      onTap: _enabled ? _activate : null,
      child: GestureDetector(
        excludeFromSemantics: true,
        behavior: HitTestBehavior.opaque,
        onTapDown: _enabled ? (_) => _start() : null,
        onTapUp: _enabled ? (_) => _cancel() : null,
        onTapCancel: _enabled ? _cancel : null,
        child: Container(
          constraints: BoxConstraints(minHeight: sos ? 58 : 48),
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: _enabled ? tone.background : theme.colorScheme.surface,
            borderRadius: radius,
          ),
          foregroundDecoration: BoxDecoration(
            borderRadius: radius,
            border: Border.all(color: _enabled ? tone.border : theme.colorScheme.outlineVariant),
          ),
          child: Stack(
            alignment: Alignment.center,
            children: [
              content(_enabled ? tone.text : theme.colorScheme.onSurfaceVariant),
              // The same label in white, uncovered as the fill moves across.
              Positioned.fill(
                child: AnimatedBuilder(
                  animation: _fill,
                  builder: (context, child) => _fill.value == 0
                      ? const SizedBox.shrink()
                      : ClipRect(clipper: _FillClipper(_fill.value), child: child),
                  child: ColoredBox(
                    color: fill,
                    child: Center(child: content(Colors.white)),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FillClipper extends CustomClipper<Rect> {
  const _FillClipper(this.value);
  final double value;

  @override
  Rect getClip(Size size) => Rect.fromLTWH(0, 0, size.width * value, size.height);

  @override
  bool shouldReclip(_FillClipper old) => old.value != value;
}
