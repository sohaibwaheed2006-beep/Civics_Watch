import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';

/// Shared frame for the signed-out screens: the brand and what the page is
/// for over a photo of a neighborhood, then the form in a card.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.title,
    required this.subtitle,
    required this.child,
    this.showBack = false,
    this.footer,
  });

  final String title;
  final String subtitle;
  final Widget child;
  final bool showBack;

  /// Something small under the card.
  final Widget? footer;

  /// How far the card reaches up into the photo.
  static const _overlap = 34.0;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _PhotoHeader(title: title, subtitle: subtitle, showBack: showBack),
              Transform.translate(
                offset: const Offset(0, -_overlap),
                child: SafeArea(
                  top: false,
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 480),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        child: Column(
                          children: [
                            Card(
                              child: Padding(
                                padding: const EdgeInsets.fromLTRB(20, 24, 20, 20),
                                child: SizedBox(width: double.infinity, child: child),
                              ),
                            ),
                            if (footer != null) ...[const SizedBox(height: 10), footer!],
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        backgroundColor: theme.scaffoldBackgroundColor,
      ),
    );
  }
}

class _PhotoHeader extends StatelessWidget {
  const _PhotoHeader({required this.title, required this.subtitle, required this.showBack});
  final String title;
  final String subtitle;
  final bool showBack;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Stack(
      children: [
        const Positioned.fill(child: ColoredBox(color: AppColors.forest)),
        Positioned.fill(
          child: Image.asset('assets/photos/auth/neighborhood.webp', fit: BoxFit.cover, excludeFromSemantics: true),
        ),
        const Positioned.fill(
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [Color(0xE60F5F59), Color(0xF0002018)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
            ),
          ),
        ),
        SafeArea(
          bottom: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 30, 20, 26 + AuthScaffold._overlap),
            child: SizedBox(
              width: double.infinity,
              child: Column(
                children: [
                  const BrandMark(size: 56, onPhoto: true),
                  const SizedBox(height: 18),
                  Semantics(
                    header: true,
                    child: Text(
                      title,
                      textAlign: TextAlign.center,
                      style: theme.textTheme.headlineSmall?.copyWith(color: Colors.white),
                    ),
                  ),
                  const SizedBox(height: 6),
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 400),
                    child: Text(
                      subtitle,
                      textAlign: TextAlign.center,
                      style: theme.textTheme.bodyMedium?.copyWith(color: const Color(0xFFDCEBE7), height: 1.4),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        if (showBack)
          const SafeArea(
            bottom: false,
            child: Padding(
              padding: EdgeInsets.all(4),
              child: BackButton(color: Colors.white),
            ),
          ),
      ],
    );
  }
}

/// A password box with a button to show what was typed.
class PasswordField extends StatefulWidget {
  const PasswordField({
    super.key,
    required this.controller,
    required this.label,
    this.helper,
    this.errorText,
    this.validator,
    this.autofillHints,
    this.onSubmitted,
  });

  final TextEditingController controller;
  final String label;
  final String? helper;
  final String? errorText;
  final FormFieldValidator<String>? validator;
  final List<String>? autofillHints;

  /// Also makes this the last field: the keyboard shows "Done".
  final VoidCallback? onSubmitted;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _hidden = true;

  @override
  Widget build(BuildContext context) => TextFormField(
    controller: widget.controller,
    obscureText: _hidden,
    autofillHints: widget.autofillHints,
    textInputAction: widget.onSubmitted == null ? TextInputAction.next : TextInputAction.done,
    onFieldSubmitted: widget.onSubmitted == null ? null : (_) => widget.onSubmitted!(),
    validator: widget.validator,
    decoration: InputDecoration(
      labelText: widget.label,
      prefixIcon: const Icon(Icons.lock_outline),
      helperText: widget.helper,
      errorText: widget.errorText,
      suffixIcon: IconButton(
        tooltip: _hidden ? 'Show password' : 'Hide password',
        icon: Icon(_hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined),
        onPressed: () => setState(() => _hidden = !_hidden),
      ),
    ),
  );
}

/// Shared field validators, matching the backend's schema rules.
class Validators {
  Validators._();

  static final _email = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');
  static final _phone = RegExp(r'^\+?[0-9\s\-()]+$');

  static String? email(String? v) {
    final value = v?.trim() ?? '';
    if (value.isEmpty) return 'Enter your email address.';
    if (!_email.hasMatch(value)) return 'Enter a valid email address.';
    return null;
  }

  static String? requiredText(String? v, String label) => (v == null || v.trim().isEmpty) ? 'Enter $label.' : null;

  static String? fullName(String? v) {
    final value = v?.trim() ?? '';
    if (value.length < 2) return 'Enter your full name (at least 2 characters).';
    return null;
  }

  static String? newPassword(String? v) {
    if (v == null || v.length < 8) return 'Use at least 8 characters.';
    if (v.length > 128) return 'Use at most 128 characters.';
    return null;
  }

  static String? optionalPhone(String? v) {
    final value = v?.trim() ?? '';
    if (value.isEmpty) return null;
    if (value.length < 5 || value.length > 32 || !_phone.hasMatch(value)) {
      return 'Digits, spaces, +, - and () only (5-32 characters).';
    }
    return null;
  }
}
