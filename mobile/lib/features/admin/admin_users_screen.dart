import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../models/department.dart';
import '../../models/user.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/filters.dart';
import '../../ui/widgets/hold_button.dart';
import '../../ui/widgets/paged_list.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../../ui/widgets/skeleton.dart';
import '../auth/auth_scaffold.dart';
import '../common/note_sheet.dart';

class AdminUsersScreen extends StatefulWidget {
  const AdminUsersScreen({super.key});

  @override
  State<AdminUsersScreen> createState() => _AdminUsersScreenState();
}

class _AdminUsersScreenState extends State<AdminUsersScreen> {
  String _search = '';
  Role? _role;
  int _version = 0;
  int? _total;
  List<Department> _departments = const [];

  @override
  void initState() {
    super.initState();
    context.read<Services>().departments.list(includeInactive: true).then((d) {
      if (mounted) setState(() => _departments = d);
    }, onError: (_) {});
  }

  String? _departmentName(int? id) => id == null ? null : _departments.where((d) => d.id == id).firstOrNull?.name;

  Future<void> _addWorker() async {
    final created = await showModalBottomSheet<User>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _CreateWorkerSheet(departments: _departments.where((d) => d.isActive).toList()),
    );
    if (created != null && mounted) {
      showSnack(context, 'Worker account created for ${created.fullName}.');
      setState(() => _version++);
    }
  }

  Future<void> _manage(User user) async {
    final done = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _ManageUserSheet(
        user: user,
        departments: _departments,
        isSelf: user.id == context.read<AuthController>().user?.id,
      ),
    );
    if (done != null && mounted) {
      showSnack(context, done);
      setState(() => _version++);
    }
  }

  @override
  Widget build(BuildContext context) {
    final service = context.read<Services>().users;
    return Scaffold(
      appBar: AppBar(title: Text(_total == null ? 'Users' : 'Users ($_total)')),
      floatingActionButton: FloatingActionButton.extended(
        // Tabs stay alive in an IndexedStack, so two FABs can coexist; a
        // shared default hero tag would clash on navigation.
        heroTag: null,
        onPressed: _addWorker,
        icon: const Icon(Icons.person_add_alt),
        label: const Text('Add worker'),
      ),
      body: Column(
        children: [
          SearchFilterBar(
            hint: 'Search name or email',
            onSearch: (v) => setState(() => _search = v),
            filters: [
              FilterMenuChip<Role>(
                label: 'Role',
                allLabel: 'All roles',
                value: _role,
                options: Role.values,
                optionLabel: (r) => r.label,
                onChanged: (r) => setState(() => _role = r),
              ),
            ],
          ),
          Expanded(
            child: PagedList<User>(
              key: ValueKey('$_search|${_role?.value}|$_version'),
              separator: 8,
              itemSkeleton: const _UserTileSkeleton(),
              fetch: (page) => service.list(page: page, search: _search, role: _role),
              onLoaded: (total) => setState(() => _total = total),
              itemBuilder: (context, u) =>
                  _UserTile(user: u, department: _departmentName(u.departmentId), onTap: () => _manage(u)),
              empty: const EmptyState(
                icon: Icons.group_outlined,
                title: 'No users match',
                message: 'Try a different search or role.',
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _UserTile extends StatelessWidget {
  const _UserTile({required this.user, required this.onTap, this.department});
  final User user;
  final String? department;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              UserAvatar(name: user.fullName, role: user.role, radius: 22),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      user.fullName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleSmall,
                    ),
                    Text(user.email, style: muted, maxLines: 1, overflow: TextOverflow.ellipsis),
                    const SizedBox(height: 7),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        RoleBadge(user.role, dense: true),
                        if (!user.isActive) const Pill(label: 'Suspended', color: AppColors.rose, dense: true),
                        if (department != null) Pill(label: department!, color: AppColors.indigo, dense: true),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 6),
              Icon(Icons.chevron_right, color: theme.colorScheme.onSurfaceVariant),
            ],
          ),
        ),
      ),
    );
  }
}

/// Same shape as a [_UserTile].
class _UserTileSkeleton extends StatelessWidget {
  const _UserTileSkeleton();

  @override
  Widget build(BuildContext context) => const Card(
    child: Padding(
      padding: EdgeInsets.all(14),
      child: Row(
        children: [
          SkeletonBox(width: 44, height: 44, radius: 22),
          SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SkeletonBox(width: 140, height: 15),
                SizedBox(height: 9),
                SkeletonBox(width: 190, height: 12),
                SizedBox(height: 7),
                SkeletonBox(width: 90, height: 20, radius: 10),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class _ManageUserSheet extends StatefulWidget {
  const _ManageUserSheet({required this.user, required this.departments, required this.isSelf});
  final User user;
  final List<Department> departments;
  final bool isSelf;

  @override
  State<_ManageUserSheet> createState() => _ManageUserSheetState();
}

class _ManageUserSheetState extends State<_ManageUserSheet> {
  late Role _role = widget.user.role;
  late int? _departmentId = widget.user.departmentId;
  bool _saving = false;
  String? _error;

  bool get _changed => _role != widget.user.role || (_role == Role.worker && _departmentId != widget.user.departmentId);

  Future<void> _save(Map<String, dynamic> changes, String done) async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await context.read<Services>().users.update(widget.user.id, changes);
      if (mounted) Navigator.pop(context, done);
    } catch (e) {
      if (mounted) setState(() => _error = ApiException.from(e).message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _saveRole() {
    if (_role == Role.worker && _departmentId == null) {
      setState(() => _error = 'Choose a department for the field worker.');
      return;
    }
    _save({
      if (_role != widget.user.role) 'role': _role.value,
      if (_role == Role.worker && _departmentId != widget.user.departmentId) 'department_id': _departmentId,
    }, '${widget.user.fullName} was updated.');
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final u = widget.user;
    final deptIds = widget.departments.map((d) => d.id).toSet();
    return SheetBody(
      title: u.fullName,
      message: u.phone == null ? u.email : '${u.email}\n${u.phone}',
      children: [
        if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 12)],
        if (widget.isSelf)
          const InfoBanner(
            kind: BannerKind.info,
            message: 'This is your own account. Change your details from Settings.',
          )
        else ...[
          Text('Role', style: theme.textTheme.labelLarge),
          const SizedBox(height: 8),
          PillTabs<Role>(
            tabs: const [
              PillTab(Role.citizen, 'Citizen'),
              PillTab(Role.worker, 'Worker'),
              PillTab(Role.admin, 'Admin'),
            ],
            selected: (r) => r == _role,
            onChanged: (r) => setState(() => _role = r),
          ),
          if (_role == Role.worker) ...[
            const SizedBox(height: 16),
            DropdownButtonFormField<int>(
              initialValue: deptIds.contains(_departmentId) ? _departmentId : null,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Department'),
              items: [
                for (final d in widget.departments)
                  DropdownMenuItem(
                    value: d.id,
                    child: Text(d.name, overflow: TextOverflow.ellipsis),
                  ),
              ],
              onChanged: (v) => setState(() => _departmentId = v),
            ),
          ],
          const SizedBox(height: 16),
          SubmitButton(label: 'Save permissions', busy: _saving, onPressed: _changed ? _saveRole : null),
          const SizedBox(height: 22),
          Text(
            u.isActive
                ? 'Suspended users cannot sign in until reactivated.'
                : 'This account is suspended and cannot sign in.',
            style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
          ),
          const SizedBox(height: 8),
          if (u.isActive)
            HoldButton(
              label: 'Hold to suspend account',
              icon: Icons.block,
              busy: _saving,
              onConfirm: () => _save({'is_active': false}, '${u.fullName} was suspended.'),
            )
          else
            OutlinedButton(
              onPressed: _saving ? null : () => _save({'is_active': true}, '${u.fullName} can sign in again.'),
              child: const Text('Reactivate account'),
            ),
        ],
      ],
    );
  }
}

class _CreateWorkerSheet extends StatefulWidget {
  const _CreateWorkerSheet({required this.departments});
  final List<Department> departments;

  @override
  State<_CreateWorkerSheet> createState() => _CreateWorkerSheetState();
}

class _CreateWorkerSheetState extends State<_CreateWorkerSheet> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _phone = TextEditingController();
  int? _departmentId;
  bool _saving = false;
  String? _error;
  Map<String, String> _fieldErrors = const {};

  @override
  void dispose() {
    for (final c in [_name, _email, _password, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _error = null;
      _fieldErrors = const {};
    });
    if (!_form.currentState!.validate()) return;
    setState(() => _saving = true);
    try {
      final user = await context.read<Services>().users.createWorker(
        fullName: _name.text,
        email: _email.text,
        password: _password.text,
        phone: _phone.text,
        departmentId: _departmentId!,
      );
      if (mounted) Navigator.pop(context, user);
    } catch (e) {
      final error = ApiException.from(e);
      if (mounted) {
        setState(() {
          _error = error.message;
          _fieldErrors = error.fieldErrors;
        });
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Form(
    key: _form,
    child: SheetBody(
      title: 'New field worker',
      message: 'They can sign in right away with this temporary password.',
      children: [
        if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 12)],
        TextFormField(
          controller: _name,
          textCapitalization: TextCapitalization.words,
          textInputAction: TextInputAction.next,
          decoration: InputDecoration(labelText: 'Full name', errorText: _fieldErrors['full_name']),
          validator: Validators.fullName,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          autocorrect: false,
          textInputAction: TextInputAction.next,
          decoration: InputDecoration(labelText: 'Email', errorText: _fieldErrors['email']),
          validator: Validators.email,
        ),
        const SizedBox(height: 12),
        PasswordField(
          controller: _password,
          label: 'Temporary password',
          helper: 'At least 8 characters. They can change it later.',
          errorText: _fieldErrors['password'],
          validator: Validators.newPassword,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _phone,
          keyboardType: TextInputType.phone,
          decoration: InputDecoration(labelText: 'Phone (optional)', errorText: _fieldErrors['phone']),
          validator: Validators.optionalPhone,
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: _departmentId,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Department'),
          items: [
            for (final d in widget.departments)
              DropdownMenuItem(
                value: d.id,
                child: Text(d.name, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: (v) => setState(() => _departmentId = v),
          validator: (v) => v == null ? 'Choose a department.' : null,
        ),
        const SizedBox(height: 18),
        SubmitButton(label: 'Create worker', busy: _saving, onPressed: _save),
      ],
    ),
  );
}
