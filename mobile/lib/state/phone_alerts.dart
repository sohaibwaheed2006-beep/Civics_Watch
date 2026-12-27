// Pop-ups on this phone: on, off, or not allowed by Android.

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api_client.dart';
import '../models/user.dart';
import '../services/notification_service.dart';
import 'auth_controller.dart';
import 'unread_notifications.dart';

enum PopupState {
  /// This device cannot show any: the app in a browser.
  unsupported,
  off,

  /// Wanted, but Android does not let the app show notifications.
  blocked,
  on,
}

/// Pop-ups on this phone for disaster alerts, SOS messages and announcements,
/// also while the app is closed. Android does the asking and showing
/// (Popups.kt); this registers the phone and follows who is signed in.
///
/// They are on from the first sign-in, as far as Android allows it. They stay
/// when a session runs out, and end when the person signs out.
class PhoneAlerts extends ChangeNotifier {
  PhoneAlerts(this._api, this._service, this._auth, this._unread, {required this.onOpen}) {
    _auth.onSignOut = () => _android('stop');
    _auth.addListener(_onAuthChanged);
    _unread.addListener(_onUnreadChanged);
    _lifecycle = AppLifecycleListener(onResume: _update);
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'opened') _open(call.arguments == true);
    });
    _android<bool>('opened').then((urgent) {
      if (urgent != null) _open(urgent);
    });
    _onAuthChanged();
  }

  static const _channel = MethodChannel('civicwatch/popups');

  final ApiClient _api;
  final NotificationService _service;
  final AuthController _auth;
  final UnreadNotifications _unread;

  /// Shows the page behind a tapped pop-up.
  final void Function(User user, {required bool urgent}) onOpen;

  late final AppLifecycleListener _lifecycle;
  PopupState? _state;
  Future<void>? _registering;
  int? _userId;
  int _seen = 0;
  bool _isBusy = false;
  bool _again = false;
  bool _isDisposed = false;

  /// A pop-up that was tapped before anybody was signed in.
  bool? _openLater;

  /// Null until it is known.
  PopupState? get state => _state;

  /// Could be on, and is not.
  bool get isMissing => _state == PopupState.off || _state == PopupState.blocked;

  /// Asks Android if needed, or opens its settings. Throws what the server
  /// says when this phone could not be added.
  Future<void> turnOn() async {
    final user = _auth.user;
    if (user == null) return;
    final allowed = await _android<bool>('ask') ?? false;
    if (!allowed) return _set(PopupState.blocked);
    await _register(user);
  }

  Future<void> turnOff() async {
    await _android<void>('stop', true);
    _set(PopupState.off);
  }

  void _onAuthChanged() {
    final id = _auth.isSignedIn ? _auth.user!.id : null;
    if (id == _userId) return;
    _userId = id;
    _seen = 0;
    _set(null);
    if (id == null) return;
    _update();
    final urgent = _openLater;
    if (urgent != null) _open(urgent);
  }

  /// Something new came in while the app is open: show it now, not at the next
  /// check in some minutes.
  void _onUnreadChanged() {
    final isMore = _unread.count > _seen;
    _seen = _unread.count;
    if (isMore && _state == PopupState.on) _android<void>('check');
  }

  void _open(bool urgent) {
    final user = _auth.user;
    _openLater = user == null ? urgent : null;
    if (user != null) onOpen(user, urgent: urgent);
  }

  /// Brings the state in line with Android and with who is signed in. Runs once
  /// at a time: Android's question itself makes the app pause and resume.
  Future<void> _update() async {
    _again = true;
    if (_isBusy) return;
    _isBusy = true;
    while (_again && !_isDisposed) {
      _again = false;
      try {
        await _follow();
      } catch (_) {
        // No connection. The next start or sign-in tries again.
        _set(PopupState.off);
      }
    }
    _isBusy = false;
  }

  Future<void> _follow() async {
    final user = _auth.user;
    if (user == null) return;
    final phone = await _android<Map<Object?, Object?>>('status');
    if (phone == null) return _set(PopupState.unsupported);
    if (phone['wanted'] == false) return _set(PopupState.off);
    var allowed = phone['allowed'] == true;
    if (!allowed && phone['asked'] == false) allowed = await _android<bool>('ask') ?? false;
    if (!allowed) return _set(PopupState.blocked);
    if (phone['user'] == user.id && phone['url'] == _api.baseUrl) return _set(PopupState.on);
    await _register(user);
  }

  /// Once at a time, see [_update].
  Future<void> _register(User user) => _registering ??= _addPhone(user).whenComplete(() => _registering = null);

  Future<void> _addPhone(User user) async {
    final url = _api.baseUrl;
    final phone = await _service.addPhone();
    // Somebody else is signed in by now, or nobody.
    if (_auth.user?.id != user.id) return;
    await _android<void>('start', {'url': url, 'key': phone.key, 'after': phone.latestId, 'user': user.id});
    _set(PopupState.on);
  }

  void _set(PopupState? state) {
    if (_isDisposed || state == _state) return;
    _state = state;
    notifyListeners();
  }

  /// Null where there is no Android behind the app.
  Future<T?> _android<T>(String method, [Object? arguments]) async {
    try {
      return await _channel.invokeMethod<T>(method, arguments);
    } on MissingPluginException {
      return null;
    }
  }

  @override
  void dispose() {
    _isDisposed = true;
    _auth.onSignOut = null;
    _auth.removeListener(_onAuthChanged);
    _unread.removeListener(_onUnreadChanged);
    _lifecycle.dispose();
    _channel.setMethodCallHandler(null);
    super.dispose();
  }
}
