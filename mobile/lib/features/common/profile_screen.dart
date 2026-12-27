import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/formatters.dart';
import '../../core/settings.dart';
import '../../models/department.dart';
import '../../models/user.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../state/phone_alerts.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../auth/auth_scaffold.dart';
import 'phone_alerts_card.dart';

/// Profile and settings for citizens and workers. Admins get the same cards
/// inside their Settings screen.
class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    // Null only for the moment between signing out and leaving this page.
    if (user == null) return const Scaffold();
    return Scaffold(
      appBar: AppBar(title: const Text('Profile & settings')),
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
          const SizedBox(height: 22),
          const SignOutButton(),
        ],
      ),
    );
  }
}

class ProfileHeaderCard extends StatelessWidget {
  const ProfileHeaderCard({super.key, required this.user});
  final User user;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              UserAvatar(name: user.fullName, role: user.role, radius: 30),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(user.fullName, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                    const SizedBox(height: 1),
                    Text(
                      user.email,
                      style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                    ),
                    const SizedBox(height: 7),
                    RoleBadge(user, dense: true),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          const Divider(),
          const SizedBox(height: 6),
          if (user.isHospitalStaff)
            InfoRow(icon: Icons.local_hospital_outlined, label: 'Hospital', value: user.hospitalName ?? 'Not recorded')
          else if (user.role == Role.worker)
            _DepartmentRow(departmentId: user.departmentId),
          InfoRow(icon: Icons.phone_outlined, label: 'Phone', value: user.phone ?? 'Not recorded'),
          InfoRow(icon: Icons.event_outlined, label: 'Member since', value: formatDate(user.createdAt)),
        ],
      ),
    );
  }
}

class _DepartmentRow extends StatefulWidget {
  const _DepartmentRow({required this.departmentId});
  final int? departmentId;

  @override
  State<_DepartmentRow> createState() => _DepartmentRowState();
}

class _DepartmentRowState extends State<_DepartmentRow> {
  late final Future<List<Department>> _departments = context.read<Services>().departments.list(includeInactive: true);

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Department>>(
    future: _departments,
    builder: (context, snap) {
      final name = snap.data?.where((d) => d.id == widget.departmentId).firstOrNull?.name;
      final loading = widget.departmentId != null && snap.connectionState != ConnectionState.done;
      return InfoRow(
        icon: Icons.apartment_outlined,
        label: 'Department',
        value: name ?? (loading ? 'Loading…' : 'Not assigned'),
      );
    },
  );
}

class EditProfileCard extends StatefulWidget {
  const EditProfileCard({super.key, required this.user});
  final User user;

  @override
  State<EditProfileCard> createState() => _EditProfileCardState();
}

class _EditProfileCardState extends State<EditProfileCard> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.user.fullName);
  late final _phone = TextEditingController(text: widget.user.phone ?? '');
  bool _saving = false;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final name = _name.text.trim();
    final phone = _phone.text.trim();
    final nameChanged = name != widget.user.fullName;
    final phoneChanged = phone != (widget.user.phone ?? '');
    if (!nameChanged && !phoneChanged) {
      showSnack(context, 'Nothing to update.');
      return;
    }
    setState(() => _saving = true);
    try {
      final updated = await context.read<Services>().auth.updateMe(
        fullName: nameChanged ? name : null,
        phone: phoneChanged && phone.isNotEmpty ? phone : null,
        clearPhone: phoneChanged && phone.isEmpty,
      );
      if (!mounted) return;
      await context.read<AuthController>().updateUser(updated);
      if (mounted) showSnack(context, 'Profile updated.');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => SectionCard(
    title: 'Personal details',
    icon: Icons.badge_outlined,
    child: Form(
      key: _form,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextFormField(
            controller: _name,
            textCapitalization: TextCapitalization.words,
            autofillHints: const [AutofillHints.name],
            decoration: const InputDecoration(labelText: 'Full name', prefixIcon: Icon(Icons.person_outline)),
            validator: Validators.fullName,
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            autofillHints: const [AutofillHints.telephoneNumber],
            decoration: const InputDecoration(
              labelText: 'Contact phone (optional)',
              prefixIcon: Icon(Icons.phone_outlined),
            ),
            validator: Validators.optionalPhone,
          ),
          const SizedBox(height: 10),
          Text(
            'Contact an administrator to change your email address.',
            style: Theme.of(context).textTheme.bodySmall
                ?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant),
          ),
          const SizedBox(height: 14),
          SubmitButton(label: 'Save changes', busy: _saving, onPressed: _save),
        ],
      ),
    ),
  );
}

class ChangePasswordCard extends StatefulWidget {
  const ChangePasswordCard({super.key});

  @override
  State<ChangePasswordCard> createState() => _ChangePasswordCardState();
}

class _ChangePasswordCardState extends State<ChangePasswordCard> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _next = TextEditingController();
  bool _open = false;
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    setState(() => _saving = true);
    try {
      await context.read<Services>().auth.changePassword(_current.text, _next.text);
      if (!mounted) return;
      _current.clear();
      _next.clear();
      setState(() => _open = false);
      showSnack(context, 'Your password has been changed.');
    } catch (e) {
      if (mounted) setState(() => _error = ApiException.from(e).message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => SectionCard(
    title: 'Password',
    icon: Icons.lock_outline,
    trailing: _open ? null : TextButton(onPressed: () => setState(() => _open = true), child: const Text('Change')),
    child: !_open
        ? Text(
            'Use at least 8 characters.',
            style: Theme.of(context).textTheme.bodySmall
                ?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant),
          )
        : Form(
            key: _form,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (_error != null) ...[
                  InfoBanner(kind: BannerKind.error, message: _error!),
                  const SizedBox(height: 12),
                ],
                PasswordField(
                  controller: _current,
                  label: 'Current password',
                  autofillHints: const [AutofillHints.password],
                  validator: (v) => (v == null || v.isEmpty) ? 'Enter your current password.' : null,
                ),
                const SizedBox(height: 12),
                PasswordField(
                  controller: _next,
                  label: 'New password',
                  helper: 'At least 8 characters.',
                  autofillHints: const [AutofillHints.newPassword],
                  onSubmitted: _save,
                  validator: (v) {
                    final base = Validators.newPassword(v);
                    if (base != null) return base;
                    if (v == _current.text) return 'Choose a password different from the current one.';
                    return null;
                  },
                ),
                const SizedBox(height: 14),
                SubmitButton(label: 'Update password', busy: _saving, onPressed: _save),
                TextButton(
                  onPressed: _saving
                      ? null
                      : () => setState(() {
                          _open = false;
                          _error = null;
                          _current.clear();
                          _next.clear();
                        }),
                  child: const Text('Cancel'),
                ),
              ],
            ),
          ),
  );
}

/// The switch for pop-ups with its space below, or nothing where there are none.
class PhoneAlertsSetting extends StatelessWidget {
  const PhoneAlertsSetting({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.select((PhoneAlerts a) => a.state);
    if (state == null || state == PopupState.unsupported) return const SizedBox.shrink();
    return const Padding(padding: EdgeInsets.only(bottom: 14), child: PhoneAlertsCard());
  }
}

class AppearanceCard extends StatelessWidget {
  const AppearanceCard({super.key});

  @override
  Widget build(BuildContext context) {
    final settings = context.watch<AppSettings>();
    return SectionCard(
      title: 'Appearance',
      icon: Icons.palette_outlined,
      child: PillTabs<ThemeMode>(
        tabs: const [
          PillTab(ThemeMode.system, 'System'),
          PillTab(ThemeMode.light, 'Light'),
          PillTab(ThemeMode.dark, 'Dark'),
        ],
        selected: (mode) => mode == settings.themeMode,
        onChanged: settings.setThemeMode,
        minSlot: 96,
      ),
    );
  }
}

class SignOutButton extends StatelessWidget {
  const SignOutButton({super.key});

  @override
  Widget build(BuildContext context) => HoldButton(
    label: 'Hold to sign out',
    icon: Icons.logout,
    duration: const Duration(milliseconds: 800),
    onConfirm: () => context.read<AuthController>().logout(),
  );
}
