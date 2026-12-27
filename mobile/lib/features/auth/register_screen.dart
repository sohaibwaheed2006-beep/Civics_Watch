// A new account. Always a citizen: administrators create the accounts of
// workers and hospital staff.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../services/services.dart';
import '../../ui/widgets/common.dart';
import 'auth_scaffold.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _submitting = false;
  String? _error;
  Map<String, String> _fieldErrors = const {};

  @override
  void dispose() {
    for (final c in [_name, _email, _phone, _password, _confirm]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _error = null;
      _fieldErrors = const {};
    });
    if (!_form.currentState!.validate()) return;
    setState(() => _submitting = true);
    try {
      await context.read<Services>().auth.register(
        fullName: _name.text,
        email: _email.text,
        password: _password.text,
        phone: _phone.text,
      );
      if (!mounted) return;
      showSnack(context, 'Account created. Please sign in.');
      context.go(Uri(path: '/login', queryParameters: {'email': _email.text.trim()}).toString());
    } catch (error) {
      final e = ApiException.from(error);
      if (mounted) {
        setState(() {
          _error = e.message;
          _fieldErrors = e.fieldErrors;
        });
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      title: 'Create your account',
      subtitle: 'Join your neighbours and help keep the city in good repair.',
      showBack: true,
      child: Form(
        key: _form,
        child: AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 16)],
              TextFormField(
                controller: _name,
                textCapitalization: TextCapitalization.words,
                autofillHints: const [AutofillHints.name],
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  labelText: 'Full name',
                  prefixIcon: const Icon(Icons.person_outline),
                  errorText: _fieldErrors['full_name'],
                ),
                validator: Validators.fullName,
              ),
              const SizedBox(height: 14),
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
              TextFormField(
                controller: _phone,
                keyboardType: TextInputType.phone,
                autofillHints: const [AutofillHints.telephoneNumber],
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  labelText: 'Phone (optional)',
                  prefixIcon: const Icon(Icons.phone_outlined),
                  errorText: _fieldErrors['phone'],
                ),
                validator: Validators.optionalPhone,
              ),
              const SizedBox(height: 14),
              PasswordField(
                controller: _password,
                label: 'Password',
                helper: 'At least 8 characters.',
                autofillHints: const [AutofillHints.newPassword],
                errorText: _fieldErrors['password'],
                validator: Validators.newPassword,
              ),
              const SizedBox(height: 14),
              PasswordField(
                controller: _confirm,
                label: 'Password again',
                autofillHints: const [AutofillHints.newPassword],
                onSubmitted: _submit,
                validator: (v) => v != _password.text ? 'The passwords do not match.' : null,
              ),
              const SizedBox(height: 22),
              SubmitButton(label: 'Create account', busy: _submitting, onPressed: _submit),
              const SizedBox(height: 8),
              TextButton(onPressed: () => context.go('/login'), child: const Text('I already have an account')),
            ],
          ),
        ),
      ),
    );
  }
}
