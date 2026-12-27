// Sign in and out, a new account, the own profile, and a forgotten password.

import '../core/api_client.dart';
import '../models/json.dart';
import '../models/user.dart';

class LoginResult {
  const LoginResult({required this.token, required this.user});
  final String token;
  final User user;
}

/// Authentication is always validated by the real backend: wrong credentials
/// are rejected and an unreachable server surfaces as an error.
class AuthService {
  AuthService(this._api);
  final ApiClient _api;

  Future<LoginResult> login(String email, String password) async {
    final data = asJson(await _api.post('/auth/login', body: {'email': email.trim(), 'password': password}));
    return LoginResult(token: str(data['access_token']) ?? '', user: User.fromJson(asJson(data['user'])));
  }

  /// Creates a citizen account. Does not sign in: the person signs in
  /// explicitly afterwards, like on the web.
  Future<User> register({
    required String fullName,
    required String email,
    required String password,
    String? phone,
  }) async {
    final body = <String, dynamic>{'full_name': fullName.trim(), 'email': email.trim(), 'password': password};
    if (phone != null && phone.trim().isNotEmpty) body['phone'] = phone.trim();
    return User.fromJson(asJson(await _api.post('/auth/register', body: body)));
  }

  Future<User> me() async => User.fromJson(asJson(await _api.get('/auth/me')));

  /// Self-service profile edit (`PATCH /auth/me`): name and phone only.
  Future<User> updateMe({String? fullName, String? phone, bool clearPhone = false}) async {
    final body = <String, dynamic>{};
    if (fullName != null) body['full_name'] = fullName.trim();
    if (clearPhone) {
      body['phone'] = null;
    } else if (phone != null) {
      body['phone'] = phone.trim();
    }
    return User.fromJson(asJson(await _api.patch('/auth/me', body: body)));
  }

  Future<void> changePassword(String current, String next) async {
    await _api.post('/auth/change-password', body: {'current_password': current, 'new_password': next});
  }

  /// The backend answers the same way whether or not the email exists.
  Future<String> forgotPassword(String email) async {
    final data = asJson(await _api.post('/auth/forgot-password', body: {'email': email.trim()}));
    return str(data['message']) ?? 'If an account exists for that email, a reset code is on its way.';
  }

  Future<String> resetPassword(String token, String newPassword) async {
    final data = asJson(
      await _api.post('/auth/reset-password', body: {'token': token.trim(), 'new_password': newPassword}),
    );
    return str(data['message']) ?? 'Your password has been reset.';
  }

  Future<void> logout() async {
    try {
      await _api.post('/auth/logout');
    } catch (_) {
      // The local session is cleared regardless.
    }
  }
}
