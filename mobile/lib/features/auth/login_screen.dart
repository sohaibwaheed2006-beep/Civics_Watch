// Sign in. The demo accounts below the form only show when the app was built
// with SHOW_DEMO_ACCOUNTS.

import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_client.dart';
import '../../core/api_error.dart';
import '../../core/config.dart';
import '../../state/auth_controller.dart';
import '../../ui/widgets/common.dart';
import 'auth_scaffold.dart';
import 'server_settings_sheet.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, this.prefillEmail});
  final String? prefillEmail;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

/// The same accounts as on the website (src/lib/demo-accounts.ts), two to a row.
const _demoAccounts = [
  [
    ('Citizen', 'citizen@example.com', Icons.person_outline),
    ('Admin', 'admin@example.com', Icons.admin_panel_settings_outlined),
  ],
  [
    ('Worker', 'worker@example.com', Icons.engineering_outlined),
    ('Hospital', 'hospital@example.com', Icons.local_hospital_outlined),
  ],
];

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  late final _email = TextEditingController(text: widget.prefillEmail ?? '');
  final _password = TextEditingController();
  bool _submitting = false;
  bool _slow = false;
  String? _error;
  Map<String, String> _fieldErrors = const {};
  Timer? _slowTimer;

  @override
  void initState() {
    super.initState();
    // Start waking the (possibly sleeping) server while the user types.
    unawaited(context.read<ApiClient>().warmUp());
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (context.read<AuthController>().consumeSessionExpired()) {
        setState(() => _error = 'You were signed out because your session ended. Please sign in again.');
      }
    });
  }

  @override
  void dispose() {
    _slowTimer?.cancel();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _error = null;
      _fieldErrors = const {};
    });
    if (!_form.currentState!.validate()) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _submitting = true;
      _slow = false;
    });
    _slowTimer = Timer(const Duration(seconds: 5), () {
      if (mounted) setState(() => _slow = true);
    });
    try {
      // The router moves on to the right home screen once this succeeds.
      await context.read<AuthController>().login(_email.text, _password.text);
    } catch (error) {
      final e = ApiException.from(error);
      if (mounted) {
        setState(() {
          _error = e.message;
          _fieldErrors = e.fieldErrors;
        });
      }
    } finally {
      _slowTimer?.cancel();
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _useDemo(String email) {
    _email.text = email;
    _password.text = 'Password123!';
    _submit();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    return AuthScaffold(
      title: 'Sign in',
      subtitle: 'Report, track and resolve neighborhood issues.',
      footer: TextButton.icon(
        onPressed: () => showServerSettingsSheet(context),
        icon: Icon(Icons.dns_outlined, size: 17, color: theme.colorScheme.onSurfaceVariant),
        label: Text('Server settings', style: muted),
      ),
      child: Form(
        key: _form,
        child: AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 16)],
              TextFormField(
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.email],
                textInputAction: TextInputAction.next,
                autocorrect: false,
                decoration: InputDecoration(
                  labelText: 'Email address',
                  prefixIcon: const Icon(Icons.mail_outline),
                  errorText: _fieldErrors['email'],
                ),
                validator: Validators.email,
              ),
              const SizedBox(height: 14),
              PasswordField(
                controller: _password,
                label: 'Password',
                autofillHints: const [AutofillHints.password],
                errorText: _fieldErrors['password'],
                onSubmitted: _submit,
                validator: (v) => (v == null || v.isEmpty) ? 'Enter your password.' : null,
              ),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () => context.push('/forgot-password'),
                  child: const Text('Forgot password?'),
                ),
              ),
              const SizedBox(height: 4),
              SubmitButton(label: 'Sign in', busy: _submitting, onPressed: _submit),
              if (_submitting && _slow) ...[
                const SizedBox(height: 10),
                Text(
                  'Still connecting. The first sign-in of the day can take up to a minute…',
                  textAlign: TextAlign.center,
                  style: muted,
                ),
              ],
              const SizedBox(height: 12),
              Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text('New here?', style: theme.textTheme.bodyMedium),
                  TextButton(onPressed: () => context.push('/register'), child: const Text('Create an account')),
                ],
              ),
              if (AppConfig.showDemoAccounts) ...[
                const SizedBox(height: 6),
                const Divider(),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Icon(Icons.group_outlined, size: 17, color: theme.colorScheme.primary),
                    const SizedBox(width: 7),
                    Expanded(child: Text('Just looking? Try a demo account', style: theme.textTheme.titleSmall)),
                  ],
                ),
                const SizedBox(height: 2),
                Text('Tap a role to sign in and look around.', style: muted),
                const SizedBox(height: 12),
                for (final (i, pair) in _demoAccounts.indexed) ...[
                  if (i > 0) const SizedBox(height: 8),
                  Row(
                    spacing: 8,
                    children: [
                      for (final (label, email, icon) in pair)
                        Expanded(
                          child: OutlinedButton(
                            style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 6)),
                            onPressed: _submitting ? null : () => _useDemo(email),
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [Icon(icon, size: 17), const SizedBox(width: 6), Text(label)],
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ],
            ],
          ),
        ),
      ),
    );
  }
}
