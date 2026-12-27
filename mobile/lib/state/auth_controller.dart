import 'package:flutter/foundation.dart';

import '../core/api_client.dart';
import '../core/api_error.dart';
import '../models/user.dart';
import '../services/auth_service.dart';

enum AuthStatus { unknown, signedOut, signedIn }

/// Owns the session. The router listens to it to guard routes by role.
class AuthController extends ChangeNotifier {
  AuthController(this._api, this._auth) {
    _api.onUnauthorized = _handleUnauthorized;
  }

  final ApiClient _api;
  final AuthService _auth;

  /// Called when the person signs out, not when a session runs out.
  Future<void> Function()? onSignOut;

  AuthStatus _status = AuthStatus.unknown;
  User? _user;
  bool _sessionExpired = false;

  AuthStatus get status => _status;
  User? get user => _user;
  bool get isSignedIn => _status == AuthStatus.signedIn && _user != null;

  /// True once after a 401 signed the user out; the sign-in screen shows a
  /// notice and then clears it.
  bool consumeSessionExpired() {
    final value = _sessionExpired;
    _sessionExpired = false;
    return value;
  }

  /// Restore a session at startup. The server is asked who the token belongs
  /// to; only a network failure falls back to the cached user, so a blip does
  /// not sign anyone out but a revoked token always does.
  Future<void> bootstrap() async {
    await _api.loadToken();
    if (!_api.hasToken) {
      _set(AuthStatus.signedOut, null);
      return;
    }
    try {
      final me = await _auth.me();
      await _api.tokenStore.writeUserJson(me.encode());
      _set(AuthStatus.signedIn, me);
    } catch (error) {
      final e = ApiException.from(error);
      if (e.status == 401) {
        await _api.setToken(null);
        _set(AuthStatus.signedOut, null);
        return;
      }
      final cached = User.decode(await _api.tokenStore.readUserJson());
      _set(cached == null ? AuthStatus.signedOut : AuthStatus.signedIn, cached);
    }
  }

  Future<User> login(String email, String password) async {
    final result = await _auth.login(email, password);
    await _api.setToken(result.token);
    await _api.tokenStore.writeUserJson(result.user.encode());
    _sessionExpired = false;
    _set(AuthStatus.signedIn, result.user);
    return result.user;
  }

  Future<void> logout() async {
    await onSignOut?.call();
    await _auth.logout();
    await _api.setToken(null);
    _set(AuthStatus.signedOut, null);
  }

  /// After a profile edit or a fresh `/auth/me`.
  Future<void> updateUser(User user) async {
    await _api.tokenStore.writeUserJson(user.encode());
    _user = user;
    notifyListeners();
  }

  Future<void> refreshUser() async {
    try {
      await updateUser(await _auth.me());
    } catch (_) {
      // Keep the current copy; a 401 is handled by the interceptor.
    }
  }

  void _handleUnauthorized() {
    if (_status != AuthStatus.signedIn) return;
    _sessionExpired = true;
    _api.setToken(null);
    _set(AuthStatus.signedOut, null);
  }

  void _set(AuthStatus status, User? user) {
    _status = status;
    _user = user;
    notifyListeners();
  }
}
