// The start of the phone app. Everything else follows from here.
//
// Where to find things in lib:
// - app.dart: what every screen can use, and the light and dark look
// - router.dart: which address opens which screen, and who may go there
// - features: the screens, one folder for each role (citizen, worker, admin)
//   or topic (auth, emergency, common); shell is the frame with the tabs at
//   the bottom
// - ui: colours, icons and photos, and in ui/widgets the building blocks that
//   several screens use
// - services: every question to the server, one file for each topic
// - models: what the data from the server looks like
// - state: what the app remembers while it runs, such as who is signed in and
//   how many messages are unread
// - core: the connection to the server, errors, settings, and who may do what
//
// Next to lib:
// - android: the Android part. MainActivity.kt and Popups.kt ring for a call
//   for help and show pop-ups while the app is closed
// - assets: the photos in the app
// - test: the automatic tests
//
// The app and the website talk to the same server (the folder app at the top
// of the project), so both show the same data.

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
