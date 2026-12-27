// The sound at a hospital's desk when somebody calls for help.

import 'package:flutter/services.dart';

const _channel = MethodChannel('civicwatch/call_sound');

/// Rings and vibrates for a new call. Android plays the phone's own notice
/// sound at alarm volume (MainActivity.kt), so a muted phone still rings.
Future<void> playCallSound() async {
  HapticFeedback.vibrate();
  try {
    await _channel.invokeMethod<void>('play');
  } catch (_) {
    // No such sound on this device; the vibration and the number stay.
  }
}
