import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart' show ThemeMode;
import 'package:shared_preferences/shared_preferences.dart';

import 'config.dart';

/// Per-device preferences: server URL override, theme, and map defaults.
///
/// Stored with shared_preferences because none of it is secret (the auth
/// token lives in secure storage instead, see [TokenStore]).
class AppSettings extends ChangeNotifier {
  AppSettings(this._prefs) {
    _apiBaseUrl = _prefs.getString(_kApiBaseUrl);
    _themeMode = _parseTheme(_prefs.getString(_kTheme));
    _mapLat = _prefs.getDouble(_kMapLat) ?? AppConfig.defaultMapLat;
    _mapLng = _prefs.getDouble(_kMapLng) ?? AppConfig.defaultMapLng;
    _mapZoom = _prefs.getDouble(_kMapZoom) ?? AppConfig.defaultMapZoom;
    _sosSound = _prefs.getBool(_kSosSound) ?? true;
  }

  static Future<AppSettings> load() async => AppSettings(await SharedPreferences.getInstance());

  static const _kApiBaseUrl = 'api_base_url';
  static const _kTheme = 'theme_mode';
  static const _kMapLat = 'map_lat';
  static const _kMapLng = 'map_lng';
  static const _kMapZoom = 'map_zoom';
  static const _kSosSound = 'sos_sound';

  final SharedPreferences _prefs;

  String? _apiBaseUrl;
  ThemeMode _themeMode = ThemeMode.system;
  double _mapLat = AppConfig.defaultMapLat;
  double _mapLng = AppConfig.defaultMapLng;
  double _mapZoom = AppConfig.defaultMapZoom;
  bool _sosSound = true;

  /// The effective API base URL (override, else the build default).
  String get apiBaseUrl => _apiBaseUrl ?? AppConfig.defaultApiBaseUrl;
  bool get hasCustomApiBaseUrl => _apiBaseUrl != null;

  ThemeMode get themeMode => _themeMode;
  double get mapLat => _mapLat;
  double get mapLng => _mapLng;
  double get mapZoom => _mapZoom;

  /// Whether a hospital's desk rings for a new call. On unless this phone
  /// switched it off: a missed call can cost a life.
  bool get sosSound => _sosSound;

  /// Set a custom server, or pass null / the default to go back to it.
  Future<void> setApiBaseUrl(String? url) async {
    final cleaned = normalizeBaseUrl(url);
    if (cleaned == null || cleaned == AppConfig.defaultApiBaseUrl) {
      _apiBaseUrl = null;
      await _prefs.remove(_kApiBaseUrl);
    } else {
      _apiBaseUrl = cleaned;
      await _prefs.setString(_kApiBaseUrl, cleaned);
    }
    notifyListeners();
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    _themeMode = mode;
    await _prefs.setString(_kTheme, mode.name);
    notifyListeners();
  }

  Future<void> setSosSound(bool on) async {
    _sosSound = on;
    await _prefs.setBool(_kSosSound, on);
    notifyListeners();
  }

  Future<void> setMapDefaults(double lat, double lng, double zoom) async {
    _mapLat = lat;
    _mapLng = lng;
    _mapZoom = zoom;
    await _prefs.setDouble(_kMapLat, lat);
    await _prefs.setDouble(_kMapLng, lng);
    await _prefs.setDouble(_kMapZoom, zoom);
    notifyListeners();
  }

  Future<void> resetMapDefaults() =>
      setMapDefaults(AppConfig.defaultMapLat, AppConfig.defaultMapLng, AppConfig.defaultMapZoom);

  static ThemeMode _parseTheme(String? value) {
    for (final mode in ThemeMode.values) {
      if (mode.name == value) return mode;
    }
    return ThemeMode.system;
  }

  /// Trim, drop trailing slashes, and reject anything that is not http(s).
  static String? normalizeBaseUrl(String? raw) {
    if (raw == null) return null;
    var value = raw.trim();
    if (value.isEmpty) return null;
    while (value.endsWith('/')) {
      value = value.substring(0, value.length - 1);
    }
    final uri = Uri.tryParse(value);
    if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https') || uri.host.isEmpty) {
      return null;
    }
    return value;
  }
}
