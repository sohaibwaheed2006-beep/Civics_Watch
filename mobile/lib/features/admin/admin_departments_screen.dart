// The city departments: add one, change its name and time limit, or switch it
// on and off.

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/formatters.dart';
import '../../models/department.dart';
import '../../services/services.dart';
import '../../ui/meta.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/async_loader.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/squash_switch.dart';
import '../common/note_sheet.dart';

class AdminDepartmentsScreen extends StatefulWidget {
  const AdminDepartmentsScreen({super.key});

  @override
  State<AdminDepartmentsScreen> createState() => _AdminDepartmentsScreenState();
}

class _AdminDepartmentsScreenState extends State<AdminDepartmentsScreen> {
  final _loader = GlobalKey<AsyncLoaderState<List<Department>>>();

  /// Switches that were flipped and are still being saved.
  final _pending = <int, bool>{};

  Future<void> _edit([Department? department]) async {
    final saved = await showModalBottomSheet<Department>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _DepartmentSheet(department: department),
    );
    if (saved != null && mounted) {
      showSnack(
        context,
        department == null ? 'Department "${saved.name}" created.' : 'Department "${saved.name}" updated.',
      );
      _loader.currentState?.reload();
    }
  }

  /// Easy to flip back, so it asks nothing.
  Future<void> _setActive(Department d, bool active) async {
    setState(() => _pending[d.id] = active);
    try {
      await context.read<Services>().departments.update(d.id, {'is_active': active});
      await _loader.currentState?.reload();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _pending.remove(d.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Departments')),
      floatingActionButton: FloatingActionButton.extended(
        // Tabs stay alive in an IndexedStack, so two FABs can coexist; a
        // shared default hero tag would clash on navigation.
        heroTag: null,
        onPressed: _edit,
        icon: const Icon(Icons.add),
        label: const Text('Add department'),
      ),
      body: AsyncLoader<List<Department>>(
        key: _loader,
        load: () => context.read<Services>().departments.list(includeInactive: true),
        errorTitle: 'Could not load the departments',
        builder: (context, departments, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
            children: [
              if (departments.isEmpty)
                const EmptyState(
                  icon: Icons.apartment_outlined,
                  title: 'No departments yet',
                  message: 'Create your first department to start routing reports.',
                ),
              for (final d in departments) ...[
                _DepartmentCard(
                  department: d,
                  active: _pending[d.id] ?? d.isActive,
                  onEdit: () => _edit(d),
                  onActive: _pending.containsKey(d.id) ? null : (v) => _setActive(d, v),
                ),
                const SizedBox(height: 10),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _DepartmentCard extends StatelessWidget {
  const _DepartmentCard({required this.department, required this.active, required this.onEdit, required this.onActive});
  final Department department;
  final bool active;
  final VoidCallback onEdit;
  final ValueChanged<bool>? onActive;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, height: 1.4);
    final d = department;
    final photo = departmentPhoto(d.name);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            onTap: onEdit,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (photo != null)
                  SizedBox(
                    height: 112,
                    child: Opacity(
                      opacity: active ? 1 : 0.45,
                      child: Image.asset(photo, fit: BoxFit.cover, excludeFromSemantics: true),
                    ),
                  ),
                Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const IconTile(Icons.apartment_outlined, color: AppColors.indigo),
                          const SizedBox(width: 12),
                          Expanded(child: Text(d.name, style: theme.textTheme.titleSmall?.copyWith(fontSize: 15))),
                          const SizedBox(width: 8),
                          Icon(Icons.edit_outlined, size: 20, color: theme.colorScheme.onSurfaceVariant),
                        ],
                      ),
                      if (d.description != null) ...[
                        const SizedBox(height: 10),
                        Text(d.description!, maxLines: 3, overflow: TextOverflow.ellipsis, style: muted),
                      ],
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          Pill(
                            label: '${formatAllowance(d.defaultSlaHours)} to respond',
                            color: AppColors.amber,
                            icon: Icons.timer_outlined,
                            dense: true,
                          ),
                          Pill(
                            label: plural(d.workerCount, 'worker'),
                            color: AppColors.teal,
                            icon: Icons.engineering_outlined,
                            dense: true,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const Divider(),
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 2, 12, 2),
            child: SwitchRow(
              title: active ? 'Active' : 'Inactive',
              subtitle: active ? 'Receives new reports' : 'Does not receive new reports',
              value: active,
              onChanged: onActive,
            ),
          ),
        ],
      ),
    );
  }
}

class _DepartmentSheet extends StatefulWidget {
  const _DepartmentSheet({this.department});
  final Department? department;

  @override
  State<_DepartmentSheet> createState() => _DepartmentSheetState();
}

class _DepartmentSheetState extends State<_DepartmentSheet> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.department?.name ?? '');
  late final _description = TextEditingController(text: widget.department?.description ?? '');
  late final _hours = TextEditingController(text: '${widget.department?.defaultSlaHours ?? 72}');
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _description.dispose();
    _hours.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    final service = context.read<Services>().departments;
    final hours = int.parse(_hours.text.trim());
    try {
      final existing = widget.department;
      final Department saved;
      if (existing == null) {
        saved = await service.create(name: _name.text, description: _description.text, defaultSlaHours: hours);
      } else {
        final description = _description.text.trim();
        saved = await service.update(existing.id, {
          'name': _name.text.trim(),
          'description': description.isEmpty ? null : description,
          'default_sla_hours': hours,
        });
      }
      if (mounted) Navigator.pop(context, saved);
    } catch (e) {
      if (mounted) setState(() => _error = ApiException.from(e).message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isNew = widget.department == null;
    return Form(
      key: _form,
      child: SheetBody(
        title: isNew ? 'New department' : 'Edit department',
        children: [
          if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 12)],
          TextFormField(
            controller: _name,
            maxLength: 150,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Name', counterText: ''),
            validator: (v) => (v?.trim().length ?? 0) < 2 ? 'Use at least 2 characters.' : null,
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _description,
            maxLength: 2000,
            minLines: 2,
            maxLines: 4,
            textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(
              labelText: 'Description (optional)',
              alignLabelWithHint: true,
              counterText: '',
            ),
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _hours,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(
              labelText: 'Response time (hours)',
              helperText: 'Sets the deadline on new work orders. 72 hours is 3 days.',
            ),
            validator: (v) {
              final n = int.tryParse(v?.trim() ?? '');
              if (n == null || n <= 0) return 'Enter a number of hours.';
              if (n > 8760) return 'At most 8760 hours, which is a year.';
              return null;
            },
          ),
          const SizedBox(height: 18),
          SubmitButton(label: isNew ? 'Create department' : 'Save changes', busy: _saving, onPressed: _save),
        ],
      ),
    );
  }
}
