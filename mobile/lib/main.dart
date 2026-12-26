import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'core/api_client.dart';
import 'core/settings.dart';
import 'core/token_store.dart';
import 'services/services.dart';
import 'state/auth_controller.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final settings = await AppSettings.load();
  final api = ApiClient(baseUrl: settings.apiBaseUrl, tokenStore: SecureTokenStore());
  // Follow a server change made from the sign-in screen.
  settings.addListener(() => api.baseUrl = settings.apiBaseUrl);

  final services = Services(api);
  final auth = AuthController(api, services.auth);

  // The free backend sleeps when idle: start waking it immediately, and
  // restore the session in parallel (the splash screen shows meanwhile).
  unawaited(api.warmUp());
  unawaited(auth.bootstrap());

  runApp(CivicWatchApp(settings: settings, services: services, auth: auth));
}
