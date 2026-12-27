import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../core/settings.dart';
import '../models/emergency.dart';
import '../services/emergency_service.dart';
import '../ui/call_sound.dart';
import 'auth_controller.dart';

/// Running alerts, the user's own SOS and how many calls wait, asked for again
/// and again while signed in. Shared by the SOS tab and the emergency pages.
///
/// Also rings at a hospital for as long as a call waits, whichever page is open.
class EmergencyState extends ChangeNotifier {
  EmergencyState(this._service, this._auth, this._settings) {
    _auth.addListener(_onAuthChanged);
    _lifecycle = AppLifecycleListener(onResume: refresh);
    _onAuthChanged();
  }

  /// How often an open call or a hospital's desk asks for news.
  static const live = Duration(seconds: 8);
  static const _calm = Duration(seconds: 30);
  static const _ringEvery = Duration(seconds: 10);

  final EmergencyService _service;
  final AuthController _auth;
  final AppSettings _settings;
  late final AppLifecycleListener _lifecycle;
  Timer? _next;
  Timer? _ring;
  int? _userId;
  EmergencyNow? _now;
  Object? _error;
  int _version = 0;

  /// Null until the first answer.
  EmergencyNow? get now => _now;

  /// Why the last try failed. Pages with data keep showing it.
  Object? get error => _error;

  /// Goes up after every change, so that lists know to load again.
  int get version => _version;

  /// What there is to see in the emergency section.
  int get waiting =>
      _now == null ? 0 : _now!.alerts.length + (_now!.mySos == null ? 0 : 1) + _now!.openCalls + _now!.waitingAlerts;

  bool get _isHospital => _auth.user?.isHospitalStaff ?? false;

  /// Nobody looks at an app in the background. A hospital still has to hear it.
  void _poll() {
    final app = WidgetsBinding.instance.lifecycleState;
    final hidden = app == AppLifecycleState.paused || app == AppLifecycleState.hidden;
    if (_isHospital || !hidden) refresh();
  }

  Future<void> refresh() async {
    final user = _userId;
    if (user == null) return;
    _next?.cancel();
    try {
      final now = await _service.now();
      if (user != _userId) return;
      _now = now;
      _error = null;
    } catch (e) {
      if (user != _userId) return;
      _error = e;
    }
    _next?.cancel();
    _next = Timer(_isHospital || _now?.mySos != null ? live : _calm, _poll);
    _updateRing();
    notifyListeners();
  }

  /// After sending, answering or closing something.
  Future<void> changed() {
    _version++;
    notifyListeners();
    return refresh();
  }

  void _onAuthChanged() {
    final id = _auth.isSignedIn ? _auth.user!.id : null;
    if (id == _userId) return;
    _userId = id;
    _next?.cancel();
    _now = null;
    _error = null;
    _version++;
    _updateRing();
    notifyListeners();
    refresh();
  }

  void _updateRing() {
    final waits = _isHospital && (_now?.openCalls ?? 0) > 0;
    if (!waits) {
      _ring?.cancel();
      _ring = null;
    } else if (_ring == null) {
      void ring() {
        if (_settings.sosSound) playCallSound();
      }

      ring();
      _ring = Timer.periodic(_ringEvery, (_) => ring());
    }
  }

  @override
  void dispose() {
    _userId = null;
    _next?.cancel();
    _ring?.cancel();
    _lifecycle.dispose();
    _auth.removeListener(_onAuthChanged);
    super.dispose();
  }
}
