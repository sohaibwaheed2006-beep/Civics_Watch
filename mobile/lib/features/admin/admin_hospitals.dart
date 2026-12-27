import 'dart:async';

import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/formatters.dart';
import '../../core/settings.dart';
import '../../models/emergency.dart';
import '../../models/user.dart';
import '../../services/services.dart';
import '../../state/emergency_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/maps.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../../ui/widgets/squash_switch.dart';
import '../emergency/hospital_parts.dart';
import '../emergency/live_list.dart';
import '../emergency/sos_form.dart';
import 'create_worker_sheet.dart';

/// Which hospitals people see, and which have somebody to answer an SOS. Only
/// to look at when [locked].
class AdminHospitalList extends StatefulWidget {
  const AdminHospitalList({super.key, required this.locked});
  final bool locked;

  @override
  State<AdminHospitalList> createState() => _AdminHospitalListState();
}

class _AdminHospitalListState extends State<AdminHospitalList> {
  final _text = TextEditingController();
  Timer? _debounce;
  String _search = '';
  bool _connected = true;
  int? _switching;

  @override
  void dispose() {
    _debounce?.cancel();
    _text.dispose();
    super.dispose();
  }

  void _typed(String text) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      if (mounted) setState(() => _search = text.trim());
    });
  }

  Future<void> _setActive(Hospital hospital, bool active) async {
    final state = context.read<EmergencyState>();
    setState(() => _switching = hospital.id);
    try {
      await context.read<Services>().emergency.saveHospital({'is_active': active}, id: hospital.id);
      if (mounted) {
        showSnack(
          context,
          active ? '${hospital.name} is shown again.' : '${hospital.name} is hidden and gets no calls.',
        );
      }
    } catch (e) {
      if (mounted) showError(context, e);
    }
    if (mounted) setState(() => _switching = null);
    await state.changed();
  }

  Future<void> _edit([Hospital? hospital]) async {
    final state = context.read<EmergencyState>();
    final done = await Navigator.of(
      context,
      rootNavigator: true,
    ).push<String>(MaterialPageRoute(builder: (_) => HospitalFormScreen(hospital: hospital)));
    if (done == null) return;
    if (mounted) showSnack(context, done);
    await state.changed();
  }

  Future<void> _addStaff(Hospital hospital) async {
    final state = context.read<EmergencyState>();
    final created = await showModalBottomSheet<User>(
      context: context,
      isScrollControlled: true,
      builder: (_) => CreateWorkerSheet(hospital: hospital),
    );
    if (created == null) return;
    if (mounted) {
      showSnack(context, '${created.fullName} can sign in now. ${hospital.name} gets SOS calls from here on.');
    }
    await state.changed();
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 10,
    children: [
      TextField(
        controller: _text,
        onChanged: _typed,
        autocorrect: false,
        textInputAction: TextInputAction.search,
        decoration: const InputDecoration(hintText: 'Search by name or city', prefixIcon: Icon(Icons.search)),
      ),
      PillTabs<bool>(
        tabs: const [PillTab(true, 'Answer here'), PillTab(false, 'All hospitals')],
        selected: (v) => v == _connected,
        onChanged: (v) => setState(() => _connected = v),
      ),
      OutlinedButton.icon(
        onPressed: widget.locked ? null : _edit,
        icon: const Icon(Icons.add, size: 19),
        label: const Text('Add hospital'),
      ),
      LiveList<Hospital>(
        key: ValueKey('$_search|$_connected'),
        step: 10,
        errorTitle: 'The hospitals did not load',
        fetch: (count) =>
            context.read<Services>().emergency.hospitals(search: _search, connected: _connected, count: count),
        builder: (context, page, more) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 10,
          children: [
            if (page.items.isEmpty)
              Card(
                child: EmptyState(
                  icon: Icons.local_hospital_outlined,
                  title: _search.isEmpty ? 'No hospital answers here yet' : 'No hospital matches',
                  message: _search.isEmpty
                      ? 'Find a hospital in the full list and give one of its people an account. '
                            'From then on it gets SOS calls.'
                      : 'Try another name or city.',
                  action: !_connected
                      ? null
                      : FilledButton.tonal(
                          onPressed: () => setState(() => _connected = false),
                          child: const Text('Show all hospitals'),
                        ),
                ),
              )
            else
              Text(plural(page.totalItems, 'hospital'), style: Theme.of(context).textTheme.labelLarge),
            for (final hospital in page.items)
              _HospitalCard(
                hospital,
                onActive: !widget.locked && _switching == null ? (active) => _setActive(hospital, active) : null,
                onEdit: widget.locked ? null : () => _edit(hospital),
                onAddStaff: !widget.locked && hospital.isActive ? () => _addStaff(hospital) : null,
              ),
            ?more,
            const HospitalCredit(),
          ],
        ),
      ),
    ],
  );
}

class _HospitalCard extends StatelessWidget {
  const _HospitalCard(this.hospital, {required this.onActive, required this.onEdit, required this.onAddStaff});
  final Hospital hospital;
  final ValueChanged<bool>? onActive;
  final VoidCallback? onEdit;
  final VoidCallback? onAddStaff;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final h = hospital;
    final compact = OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 8));
    return SectionCard(
      padding: const EdgeInsets.fromLTRB(14, 8, 10, 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: Text(h.name, style: theme.textTheme.titleSmall)),
              SquashSwitch(value: h.isActive, onChanged: onActive, label: '${h.name} is shown and can get calls'),
            ],
          ),
          Text(
            [?(h.address ?? h.city), h.phone ?? 'no phone number'].join(', '),
            style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, height: 1.4),
          ),
          if (h.staffCount > 0 || !h.isActive) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              children: [
                if (h.staffCount > 0)
                  Pill(label: plural(h.staffCount, 'account'), color: AppColors.emerald, dense: true),
                if (!h.isActive) const Pill(label: 'Hidden', color: AppColors.slate, dense: true),
              ],
            ),
          ],
          const SizedBox(height: 10),
          Row(
            spacing: 8,
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  style: compact,
                  onPressed: onEdit,
                  icon: const Icon(Icons.edit_outlined, size: 18),
                  label: Text('Edit', semanticsLabel: 'Edit ${h.name}'),
                ),
              ),
              Expanded(
                child: OutlinedButton.icon(
                  style: compact,
                  onPressed: onAddStaff,
                  icon: const Icon(Icons.person_add_alt, size: 18),
                  label: Text('Add staff', semanticsLabel: 'Add staff to ${h.name}'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// A new hospital, or a correction. Returns what was done, in words.
class HospitalFormScreen extends StatefulWidget {
  const HospitalFormScreen({super.key, this.hospital});
  final Hospital? hospital;

  @override
  State<HospitalFormScreen> createState() => _HospitalFormScreenState();
}

class _HospitalFormScreenState extends State<HospitalFormScreen> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.hospital?.name);
  late final _city = TextEditingController(text: widget.hospital?.city);
  late final _phone = TextEditingController(text: widget.hospital?.phone);
  late final _address = TextEditingController(text: widget.hospital?.address);
  late LatLng? _place = widget.hospital == null ? null : LatLng(widget.hospital!.latitude, widget.hospital!.longitude);
  bool _saving = false;
  bool _checked = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_name, _city, _phone, _address]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _checked = true;
      _error = null;
    });
    if (!_form.currentState!.validate() || _place == null) return;
    setState(() => _saving = true);
    String? text(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();
    try {
      final saved = await context.read<Services>().emergency.saveHospital({
        'name': _name.text.trim(),
        'city': text(_city),
        'address': text(_address),
        'phone': text(_phone),
        'latitude': _place!.latitude,
        'longitude': _place!.longitude,
      }, id: widget.hospital?.id);
      if (!mounted) return;
      Navigator.pop(
        context,
        widget.hospital == null ? '${saved.name} is on the map now.' : '${saved.name} has been updated.',
      );
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = ApiException.from(e).message;
          _saving = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final settings = context.read<AppSettings>();
    return Scaffold(
      appBar: AppBar(title: Text(widget.hospital == null ? 'Add hospital' : 'Edit hospital')),
      body: SafeArea(
        top: false,
        child: Form(
          key: _form,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 14,
              children: [
                Text(
                  'People see this in an emergency, so check the number and the place.',
                  style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                ),
                TextFormField(
                  controller: _name,
                  textCapitalization: TextCapitalization.words,
                  decoration: const InputDecoration(labelText: 'Name'),
                  validator: (v) => (v?.trim().length ?? 0) < 3 ? 'At least 3 letters' : null,
                ),
                TextFormField(
                  controller: _city,
                  textCapitalization: TextCapitalization.words,
                  decoration: const InputDecoration(labelText: 'City (optional)'),
                ),
                TextFormField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'Phone (optional)'),
                  validator: (v) => (v ?? '').trim().isEmpty ? null : sosPhoneError(v!),
                ),
                TextFormField(
                  controller: _address,
                  textCapitalization: TextCapitalization.words,
                  decoration: const InputDecoration(labelText: 'Address (optional)'),
                ),
                LocationPicker(
                  value: _place,
                  onChanged: (place) => setState(() => _place = place),
                  fallbackCenter: LatLng(settings.mapLat, settings.mapLng),
                  fallbackZoom: settings.mapZoom,
                ),
                if (_checked && _place == null)
                  Text(
                    'Place the pin on the map',
                    style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.error),
                  ),
                if (_error != null) InfoBanner(kind: BannerKind.error, message: _error!),
                SubmitButton(
                  label: widget.hospital == null ? 'Add hospital' : 'Save changes',
                  busy: _saving,
                  onPressed: _save,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
