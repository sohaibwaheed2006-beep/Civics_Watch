import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Where the session lives between launches: the bearer token and a cached
/// copy of the signed-in user (used only to stay signed in through a network
/// blip at startup; the server is always asked first).
abstract class TokenStore {
  Future<String?> readToken();
  Future<void> writeToken(String token);
  Future<String?> readUserJson();
  Future<void> writeUserJson(String json);
  Future<void> clear();
}

/// Keychain (iOS) / Keystore-backed (Android) storage.
class SecureTokenStore implements TokenStore {
  SecureTokenStore([FlutterSecureStorage? storage]) : _storage = storage ?? const FlutterSecureStorage();

  final FlutterSecureStorage _storage;
  static const _kToken = 'nir_auth_token';
  static const _kUser = 'nir_auth_user';

  @override
  Future<String?> readToken() async {
    try {
      return await _storage.read(key: _kToken);
    } catch (_) {
      // A corrupted keystore entry (e.g. after an OS restore) must not brick
      // the app: treat it as signed out.
      return null;
    }
  }

  @override
  Future<void> writeToken(String token) => _storage.write(key: _kToken, value: token);

  @override
  Future<String?> readUserJson() async {
    try {
      return await _storage.read(key: _kUser);
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> writeUserJson(String json) => _storage.write(key: _kUser, value: json);

  @override
  Future<void> clear() async {
    try {
      await _storage.delete(key: _kToken);
      await _storage.delete(key: _kUser);
    } catch (_) {
      // Nothing more we can do; the in-memory session is already cleared.
    }
  }
}

/// In-memory store for tests.
class MemoryTokenStore implements TokenStore {
  String? token;
  String? userJson;

  @override
  Future<String?> readToken() async => token;
  @override
  Future<void> writeToken(String value) async => token = value;
  @override
  Future<String?> readUserJson() async => userJson;
  @override
  Future<void> writeUserJson(String json) async => userJson = json;
  @override
  Future<void> clear() async {
    token = null;
    userJson = null;
  }
}
