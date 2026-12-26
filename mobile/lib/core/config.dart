/// Build-time configuration.
///
/// Every value can be overridden at build time with `--dart-define`, e.g.
///
/// ```sh
/// flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000/api/v1
/// ```
///
/// The API base URL can also be changed at runtime from the sign-in screen
/// (Server settings), which is stored per device by [AppSettings].
class AppConfig {
  AppConfig._();

  static const String appName = 'CivicWatch';

  /// The deployed FastAPI backend, INCLUDING the `/api/v1` suffix. Matches
  /// `VITE_API_BASE_URL` in the web app's `.env.production`.
  static const String defaultApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://nir-backend.onrender.com/api/v1',
  );

  /// Whether the sign-in screen offers the demo accounts. On while developing,
  /// off in a store build unless asked for with
  /// `--dart-define=SHOW_DEMO_ACCOUNTS=true`.
  static const bool showDemoAccounts = bool.fromEnvironment(
    'SHOW_DEMO_ACCOUNTS',
    defaultValue: !bool.fromEnvironment('dart.vm.product'),
  );

  /// Default map view: all of Pakistan (same defaults as the web app).
  static const double defaultMapLat = 30.3753;
  static const double defaultMapLng = 69.3451;
  static const double defaultMapZoom = 5;

  /// Identifies this app to the OpenStreetMap tile and Nominatim services, as
  /// their usage policies require. Generic on purpose: no user data.
  static const String userAgent = 'CivicWatch-Mobile/1.0';
  static const String osmUserAgentPackage = 'com.neighborhoodreporter.neighborhood_reporter';

  /// The free Render backend sleeps when idle and needs ~30-50 s to wake, so a
  /// short timeout would turn every first request into a failure.
  static const Duration requestTimeout = Duration(seconds: 90);

  /// Photo analysis = possible cold start + up to two vision-model attempts.
  static const Duration photoAnalysisTimeout = Duration(seconds: 120);

  /// Backend limits (see `MAX_UPLOAD_SIZE_MB` and the photo validator).
  static const int maxPhotoBytes = 5 * 1024 * 1024;
}
