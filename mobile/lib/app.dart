// The app around every screen: it hands out what all screens share (settings,
// server access, who is signed in, unread messages, emergencies, pop-ups) and
// sets the light or dark look.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import 'core/api_client.dart';
import 'core/config.dart';
import 'core/settings.dart';
import 'router.dart';
import 'services/services.dart';
import 'state/auth_controller.dart';
import 'state/emergency_state.dart';
import 'state/phone_alerts.dart';
import 'state/unread_notifications.dart';
import 'ui/meta.dart';
import 'ui/theme.dart';

class CivicWatchApp extends StatefulWidget {
  const CivicWatchApp({super.key, required this.settings, required this.services, required this.auth});

  final AppSettings settings;
  final Services services;
  final AuthController auth;

  @override
  State<CivicWatchApp> createState() => _CivicWatchAppState();
}

class _CivicWatchAppState extends State<CivicWatchApp> {
  // Built once: rebuilding the router would reset navigation.
  late final GoRouter _router = buildRouter(widget.auth);

  @override
  void dispose() {
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<AppSettings>.value(value: widget.settings),
        Provider<Services>.value(value: widget.services),
        Provider<ApiClient>.value(value: widget.services.api),
        ChangeNotifierProvider<AuthController>.value(value: widget.auth),
        ChangeNotifierProvider<UnreadNotifications>(
          create: (_) => UnreadNotifications(widget.services.notifications, widget.auth),
        ),
        // Not lazy: a hospital must hear a call before anybody opens its page.
        ChangeNotifierProvider<EmergencyState>(
          lazy: false,
          create: (_) => EmergencyState(widget.services.emergency, widget.auth, widget.settings),
        ),
        // Not lazy: it follows who signs in, and opens the page of a tapped pop-up.
        ChangeNotifierProvider<PhoneAlerts>(
          lazy: false,
          create: (context) => PhoneAlerts(
            widget.services.api,
            widget.services.notifications,
            widget.auth,
            context.read<UnreadNotifications>(),
            onOpen: (user, {required urgent}) => _router.go(urgent ? user.emergencyPath : user.alertsPath),
          ),
        ),
      ],
      child: Consumer<AppSettings>(
        builder: (context, settings, _) => MaterialApp.router(
          title: AppConfig.appName,
          debugShowCheckedModeBanner: false,
          theme: buildTheme(Brightness.light),
          darkTheme: buildTheme(Brightness.dark),
          themeMode: settings.themeMode,
          routerConfig: _router,
          // flutter_map and fl_chart still read the legacy
          // `package:flutter/material.dart` theme; the bridge maps ours onto it.
          // ignore: deprecated_member_use
          builder: (context, child) => MaterialUiCompatibilityBridge(child: child ?? const SizedBox.shrink()),
        ),
      ),
    );
  }
}
