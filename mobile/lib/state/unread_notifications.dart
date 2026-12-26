import 'dart:async';

import 'package:flutter/foundation.dart';

import '../services/notification_service.dart';
import 'auth_controller.dart';

/// The unread badge on the Alerts tab. Refreshed when the shell opens, when
/// tabs change, after marking notifications read, and once a minute while
/// signed in.
class UnreadNotifications extends ChangeNotifier {
  UnreadNotifications(this._service, this._auth) {
    _auth.addListener(_onAuthChanged);
    _onAuthChanged();
  }

  final NotificationService _service;
  final AuthController _auth;
  Timer? _timer;
  int _count = 0;

  int get count => _count;

  Future<void> refresh() async {
    if (!_auth.isSignedIn) return;
    try {
      final next = await _service.unreadCount();
      if (next != _count) {
        _count = next;
        notifyListeners();
      }
    } catch (_) {
      // A badge is not worth an error message.
    }
  }

  void set(int value) {
    if (value == _count) return;
    _count = value;
    notifyListeners();
  }

  void _onAuthChanged() {
    _timer?.cancel();
    if (_auth.isSignedIn) {
      refresh();
      _timer = Timer.periodic(const Duration(minutes: 1), (_) => refresh());
    } else if (_count != 0) {
      _count = 0;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _auth.removeListener(_onAuthChanged);
    super.dispose();
  }
}
