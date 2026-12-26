import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../services/services.dart';
import '../../ui/widgets/common.dart';
import 'auth_scaffold.dart';

class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  bool _submitting = false;
  String? _sentMessage;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final message = await context.read<Services>().auth.forgotPassword(_email.text);
      if (mounted) setState(() => _sentMessage = message);
    } catch (error) {
      if (mounted) setState(() => _error = ApiException.from(error).message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sent = _sentMessage != null;
    return AuthScaffold(
      title: 'Forgot your password?',
      subtitle: "We will email you a link to choose a new one.",
      showBack: true,
      child: Form(
        key: _form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (sent) ...[
              InfoBanner(
                kind: BannerKind.success,
                title: 'Check your email',
                message: '$_sentMessage\n\nThe link opens the reset page. You can also paste the code from it here.',
              ),
              const SizedBox(height: 16),
              FilledButton(onPressed: () => context.push('/reset-password'), child: const Text('I have a reset code')),
              TextButton(onPressed: () => context.go('/login'), child: const Text('Back to sign in')),
            ] else ...[
              if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 16)],
              TextFormField(
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                autocorrect: false,
                textInputAction: TextInputAction.done,
                onFieldSubmitted: (_) => _submit(),
                decoration: const InputDecoration(labelText: 'Email address', prefixIcon: Icon(Icons.mail_outline)),
                validator: Validators.email,
              ),
              const SizedBox(height: 20),
              SubmitButton(label: 'Send the link', busy: _submitting, onPressed: _submit),
              const SizedBox(height: 4),
              TextButton(
                onPressed: () => context.push('/reset-password'),
                child: const Text('I already have a reset code'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class ResetPasswordScreen extends StatefulWidget {
  const ResetPasswordScreen({super.key, this.token});
  final String? token;

  @override
  State<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends State<ResetPasswordScreen> {
  final _form = GlobalKey<FormState>();
  late final _token = TextEditingController(text: widget.token ?? '');
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _token.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  /// Accept either the raw token or the whole link from the email.
  String get _cleanToken {
    final text = _token.text.trim();
    final uri = Uri.tryParse(text);
    return uri?.queryParameters['token'] ?? text;
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final message = await context.read<Services>().auth.resetPassword(_cleanToken, _password.text);
      if (!mounted) return;
      showSnack(context, message);
      context.go('/login');
    } catch (error) {
      if (mounted) setState(() => _error = ApiException.from(error).message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      title: 'Choose a new password',
      subtitle: 'Paste the reset link or code from your email, then set a new password.',
      showBack: true,
      child: Form(
        key: _form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 16)],
            TextFormField(
              controller: _token,
              autocorrect: false,
              maxLines: 2,
              minLines: 1,
              decoration: const InputDecoration(labelText: 'Reset link or code', prefixIcon: Icon(Icons.key_outlined)),
              validator: (v) => Validators.requiredText(v, 'the reset code'),
            ),
            const SizedBox(height: 14),
            PasswordField(
              controller: _password,
              label: 'New password',
              helper: 'At least 8 characters.',
              autofillHints: const [AutofillHints.newPassword],
              validator: Validators.newPassword,
            ),
            const SizedBox(height: 14),
            PasswordField(
              controller: _confirm,
              label: 'New password again',
              autofillHints: const [AutofillHints.newPassword],
              onSubmitted: _submit,
              validator: (v) => v != _password.text ? 'The passwords do not match.' : null,
            ),
            const SizedBox(height: 22),
            SubmitButton(label: 'Save new password', busy: _submitting, onPressed: _submit),
          ],
        ),
      ),
    );
  }
}
