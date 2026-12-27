// The administrator's own account, pop-ups, light or dark, where maps start,
// and a check of the server connection.

import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/settings.dart';
import '../../state/auth_controller.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/maps.dart';
import '../common/profile_screen.dart';

class AdminSettingsScreen extends StatelessWidget {
  const AdminSettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    if (user == null) return const Scaffold();
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          ProfileHeaderCard(user: user),
          const SizedBox(height: 14),
          EditProfileCard(user: user),
          const SizedBox(height: 14),
          const ChangePasswordCard(),
          const SizedBox(height: 14),
          const PhoneAlertsSetting(),
          const AppearanceCard(),
          const SizedBox(height: 14),
          const _MapStartCard(),
          const SizedBox(height: 14),
          const _ServerCard(),
          const SizedBox(height: 22),
          const SignOutButton(),
        ],
      ),
    );
  }
}

/// Where maps open on this phone before any report has loaded.
class _MapStartCard extends StatefulWidget {
  const _MapStartCard();

  @override
  State<_MapStartCard> createState() => _MapStartCardState();
}

class _MapStartCardState extends State<_MapStartCard> {
  late final _settings = context.read<AppSettings>();
  late LatLng _point = LatLng(_settings.mapLat, _settings.mapLng);

  Future<void> _save(LatLng point, String done) async {
    setState(() => _point = point);
    await _settings.setMapDefaults(point.latitude, point.longitude, 12);
    if (mounted) showSnack(context, done);
  }

  @override
  Widget build(BuildContext context) => SectionCard(
    title: 'Map default view',
    icon: Icons.map_outlined,
    subtitle: 'Where maps open before reports load. Tap your city; it is saved on this phone.',
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LocationPicker(
          value: _point,
          onChanged: (p) => _save(p, 'Map default view saved.'),
          fallbackCenter: _point,
          height: 220,
        ),
        TextButton(
          onPressed: () async {
            await _settings.resetMapDefaults();
            if (!context.mounted) return;
            setState(() => _point = const LatLng(AppConfig.defaultMapLat, AppConfig.defaultMapLng));
            showSnack(context, 'Map default view reset.');
          },
          child: const Text('Reset'),
        ),
      ],
    ),
  );
}

class _ServerCard extends StatefulWidget {
  const _ServerCard();

  @override
  State<_ServerCard> createState() => _ServerCardState();
}

class _ServerCardState extends State<_ServerCard> {
  bool? _ok;
  bool _testing = false;

  Future<void> _test() async {
    setState(() => _testing = true);
    final ok = await context.read<ApiClient>().warmUp();
    if (mounted) {
      setState(() {
        _ok = ok;
        _testing = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ok = _ok;
    return SectionCard(
      title: 'Server connection',
      icon: Icons.dns_outlined,
      subtitle: 'To use another server, sign out and open "Server settings" on the sign-in page.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InfoRow(label: 'Address', value: context.read<ApiClient>().baseUrl),
          if (ok != null) ...[
            const SizedBox(height: 6),
            InfoBanner(
              kind: ok ? BannerKind.success : BannerKind.warning,
              message: ok ? 'The server answered.' : 'No answer. A sleeping server can take a minute to start.',
            ),
          ],
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: _testing ? null : _test,
            icon: _testing
                ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.wifi_tethering, size: 18),
            label: Text(_testing ? 'Checking…' : 'Test connection'),
          ),
        ],
      ),
    );
  }
}
