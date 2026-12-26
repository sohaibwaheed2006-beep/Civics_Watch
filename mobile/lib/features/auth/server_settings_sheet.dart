import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/settings.dart';
import '../../ui/widgets/common.dart';

/// Lets a tester point the app at another backend (e.g. a local one:
/// `http://10.0.2.2:8000/api/v1` from the Android emulator).
Future<void> showServerSettingsSheet(BuildContext context) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  builder: (_) => const _ServerSettingsSheet(),
);

class _ServerSettingsSheet extends StatefulWidget {
  const _ServerSettingsSheet();

  @override
  State<_ServerSettingsSheet> createState() => _ServerSettingsSheetState();
}

class _ServerSettingsSheetState extends State<_ServerSettingsSheet> {
  late final _controller = TextEditingController(text: context.read<AppSettings>().apiBaseUrl);
  bool _testing = false;
  String? _result;
  bool _ok = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _test() async {
    final url = AppSettings.normalizeBaseUrl(_controller.text);
    if (url == null) {
      setState(() {
        _ok = false;
        _result = 'Enter a full http:// or https:// address.';
      });
      return;
    }
    setState(() {
      _testing = true;
      _result = null;
    });
    final probe = ApiClient(baseUrl: url, tokenStore: context.read<ApiClient>().tokenStore);
    final ok = await probe.warmUp();
    if (!mounted) return;
    setState(() {
      _testing = false;
      _ok = ok;
      _result = ok
          ? 'The server answered.'
          : 'No answer from ${probe.origin}/health. Check the address, and that your phone is on the same Wi-Fi.';
    });
  }

  Future<void> _save({bool reset = false}) async {
    final settings = context.read<AppSettings>();
    if (reset) {
      await settings.setApiBaseUrl(null);
    } else {
      final url = AppSettings.normalizeBaseUrl(_controller.text);
      if (url == null) {
        setState(() {
          _ok = false;
          _result = 'Enter a full http:// or https:// address.';
        });
        return;
      }
      await settings.setApiBaseUrl(url);
    }
    if (!mounted) return;
    Navigator.pop(context);
    showSnack(context, 'Now using ${settings.apiBaseUrl}');
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, MediaQuery.viewInsetsOf(context).bottom + 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Server', style: theme.textTheme.titleLarge),
          const SizedBox(height: 6),
          Text(
            'The address the app talks to. It ends in /api/v1. When you run CivicWatch on a computer, use that computer\'s address on your Wi-Fi.',
            style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _controller,
            keyboardType: TextInputType.url,
            autocorrect: false,
            decoration: const InputDecoration(labelText: 'Server address', hintText: 'http://192.168.1.10:8000/api/v1'),
          ),
          const SizedBox(height: 8),
          Text(
            'Normally: ${AppConfig.defaultApiBaseUrl}',
            style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
          ),
          if (_result != null) ...[
            const SizedBox(height: 12),
            InfoBanner(kind: _ok ? BannerKind.success : BannerKind.warning, message: _result!),
          ],
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _testing ? null : _test,
                  icon: _testing
                      ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2))
                      : const Icon(Icons.network_check, size: 20),
                  label: const Text('Test'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton(onPressed: _save, child: const Text('Save')),
              ),
            ],
          ),
          TextButton(onPressed: () => _save(reset: true), child: const Text('Use the normal server')),
        ],
      ),
    );
  }
}
