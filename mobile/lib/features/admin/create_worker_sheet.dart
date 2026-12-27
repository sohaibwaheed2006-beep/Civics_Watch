// The form for a new worker account, at a department or at a hospital.

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../models/department.dart';
import '../../models/emergency.dart';
import '../../services/services.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../auth/auth_scaffold.dart';
import '../common/note_sheet.dart';
import '../emergency/hospital_parts.dart';

/// Where a worker works: at a department, which repairs things, or at a
/// hospital, which answers calls for help.
class WorkplaceField extends StatelessWidget {
  const WorkplaceField({
    super.key,
    required this.atHospital,
    required this.onAtHospital,
    required this.departments,
    required this.departmentId,
    required this.onDepartment,
    required this.hospital,
    required this.onHospital,
  });

  final bool atHospital;
  final ValueChanged<bool> onAtHospital;
  final List<Department> departments;
  final int? departmentId;
  final ValueChanged<int?> onDepartment;
  final Hospital? hospital;
  final ValueChanged<Hospital?> onHospital;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 12,
    children: [
      PillTabs<bool>(
        tabs: const [PillTab(false, 'Department'), PillTab(true, 'Hospital (SOS)')],
        selected: (v) => v == atHospital,
        onChanged: onAtHospital,
      ),
      if (atHospital)
        HospitalPicker(value: hospital, onChanged: onHospital)
      else
        DropdownButtonFormField<int>(
          initialValue: departments.any((d) => d.id == departmentId) ? departmentId : null,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Department'),
          items: [
            for (final d in departments)
              DropdownMenuItem(
                value: d.id,
                child: Text(d.name, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: onDepartment,
        ),
    ],
  );
}

/// A new account for somebody who works. Returns it.
class CreateWorkerSheet extends StatefulWidget {
  const CreateWorkerSheet({super.key, this.departments = const [], this.hospital});
  final List<Department> departments;

  /// Set when the sheet was opened from this hospital.
  final Hospital? hospital;

  @override
  State<CreateWorkerSheet> createState() => _CreateWorkerSheetState();
}

class _CreateWorkerSheetState extends State<CreateWorkerSheet> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _phone = TextEditingController();
  late bool _atHospital = widget.hospital != null;
  late Hospital? _hospital = widget.hospital;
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
    if (_atHospital ? _hospital == null : _departmentId == null) {
      setState(() => _error = _atHospital ? 'Choose a hospital.' : 'Choose a department.');
      return;
    }
    setState(() => _saving = true);
    try {
      final user = await context.read<Services>().users.createWorker(
        fullName: _name.text,
        email: _email.text,
        password: _password.text,
        phone: _phone.text,
        departmentId: _atHospital ? null : _departmentId,
        hospitalId: _atHospital ? _hospital!.id : null,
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
      title: widget.hospital == null ? 'New worker' : 'New hospital staff',
      message: [
        if (widget.hospital != null) '${widget.hospital!.name}.',
        'They can sign in right away with this temporary password.',
      ].join(' '),
      children: [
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
        if (widget.hospital == null) ...[
          const SizedBox(height: 16),
          Text('Works at', style: Theme.of(context).textTheme.labelLarge),
          const SizedBox(height: 8),
          WorkplaceField(
            atHospital: _atHospital,
            onAtHospital: (v) => setState(() => _atHospital = v),
            departments: widget.departments,
            departmentId: _departmentId,
            onDepartment: (v) => setState(() => _departmentId = v),
            hospital: _hospital,
            onHospital: (v) => setState(() => _hospital = v),
          ),
        ],
        const SizedBox(height: 18),
        // Next to the button: the sheet is long, and the top may be out of sight.
        if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 12)],
        SubmitButton(label: 'Create account', busy: _saving, onPressed: _save),
      ],
    ),
  );
}
