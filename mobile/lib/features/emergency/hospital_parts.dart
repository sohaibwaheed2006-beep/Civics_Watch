// The list of hospitals nearby, and choosing a hospital.

import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/formatters.dart';
import '../../models/emergency.dart';
import '../../services/services.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/maps.dart';
import 'alert_parts.dart';

/// Hospitals nearest first, each with the ways to reach it.
class HospitalList extends StatefulWidget {
  const HospitalList(this.hospitals, {super.key, this.chosenId, this.onChoose});
  final List<NearHospital> hospitals;
  final int? chosenId;

  /// Offers to send the SOS to a hospital that answers here.
  final ValueChanged<NearHospital>? onChoose;

  @override
  State<HospitalList> createState() => _HospitalListState();
}

class _HospitalListState extends State<HospitalList> {
  static const _atFirst = 5;
  bool _showAll = false;

  @override
  Widget build(BuildContext context) {
    // One that answers here is never hidden behind the button.
    final shown = [
      for (final (i, h) in widget.hospitals.indexed)
        if (_showAll || i < _atFirst || h.answersHere) h,
    ];
    final hidden = widget.hospitals.length - shown.length;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (i, h) in shown.indexed) ...[
          if (i > 0) const Divider(),
          _HospitalRow(
            h,
            chosen: h.id == widget.chosenId,
            onChoose: h.answersHere && widget.onChoose != null ? () => widget.onChoose!(h) : null,
          ),
        ],
        if (hidden > 0)
          TextButton.icon(
            onPressed: () => setState(() => _showAll = true),
            icon: const Icon(Icons.expand_more, size: 18),
            label: Text('Show $hidden more'),
          ),
      ],
    );
  }
}

class _HospitalRow extends StatelessWidget {
  const _HospitalRow(this.hospital, {required this.chosen, this.onChoose});
  final NearHospital hospital;
  final bool chosen;
  final VoidCallback? onChoose;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    final h = hospital;
    final place = h.address ?? h.city;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 12,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 2,
                  children: [
                    Text(h.name, style: theme.textTheme.titleSmall),
                    if (place != null) Text(place, maxLines: 2, overflow: TextOverflow.ellipsis, style: muted),
                  ],
                ),
              ),
              Text(formatDistance(h.distanceKm), style: theme.textTheme.labelLarge),
            ],
          ),
          if (h.answersHere) ...[
            const SizedBox(height: 7),
            const Pill(
              label: 'Answers SOS here',
              color: AppColors.emerald,
              icon: Icons.check_circle_outline,
              dense: true,
            ),
          ],
          const SizedBox(height: 9),
          if (h.phone == null) ...[Text('No phone number known', style: muted), const SizedBox(height: 6)],
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (h.phone != null) CallButton(h.phone!, label: 'Call', name: h.name),
              DirectionsButton(h.latitude, h.longitude, name: h.name),
              if (onChoose != null)
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Tone.of(context, AppColors.rose).text,
                    backgroundColor: chosen ? Tone.of(context, AppColors.rose).background : null,
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                  ),
                  onPressed: onChoose,
                  icon: Icon(chosen ? Icons.check : Icons.sos, size: 18),
                  label: Text(chosen ? 'Chosen for your SOS' : 'Send my SOS here'),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Opens the dialler with this number.
class CallButton extends StatelessWidget {
  const CallButton(this.phone, {super.key, required this.label, this.name});
  final String phone;
  final String label;

  /// Whom it calls, for screen readers.
  final String? name;

  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
    style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 14)),
    onPressed: () => callNumber(context, phone),
    icon: const Icon(Icons.phone_outlined, size: 18),
    label: Text(label, semanticsLabel: name == null ? null : '$label $name'),
  );
}

/// Opens the way there in the maps app.
class DirectionsButton extends StatelessWidget {
  const DirectionsButton(this.latitude, this.longitude, {super.key, this.label = 'Directions', this.name});
  final double latitude;
  final double longitude;
  final String label;
  final String? name;

  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
    style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 14)),
    onPressed: () => openInMaps(context, latitude, longitude, directions: true),
    icon: const Icon(Icons.navigation_outlined, size: 18),
    label: Text(label, semanticsLabel: name == null ? null : '$label to $name'),
  );
}

/// The licence of the list asks for this line.
class HospitalCredit extends StatelessWidget {
  const HospitalCredit({super.key});

  @override
  Widget build(BuildContext context) => InkWell(
    onTap: () => openLink(context, 'https://www.openstreetmap.org/copyright'),
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Text(
        'Hospital list © OpenStreetMap contributors. A number or an address can be out of date.',
        style: Theme.of(context).textTheme.labelSmall?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant),
      ),
    ),
  );
}

/// Finds one of two thousand hospitals by typing. Administrators only.
class HospitalPicker extends StatefulWidget {
  const HospitalPicker({
    super.key,
    required this.value,
    required this.onChanged,
    this.connectedOnly = false,
    this.errorText,
  });

  final Hospital? value;
  final ValueChanged<Hospital?> onChanged;

  /// Only hospitals with somebody who can answer.
  final bool connectedOnly;
  final String? errorText;

  @override
  State<HospitalPicker> createState() => _HospitalPickerState();
}

class _HospitalPickerState extends State<HospitalPicker> {
  final _text = TextEditingController();
  Timer? _debounce;
  List<Hospital>? _found;
  String? _error;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    if (widget.connectedOnly) _search();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _text.dispose();
    super.dispose();
  }

  void _typed(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), _search);
  }

  Future<void> _search() async {
    final generation = ++_generation;
    final text = _text.text.trim();
    // Two thousand names say nothing until something is typed.
    if (!widget.connectedOnly && text.length < 2) {
      setState(() => _found = null);
      return;
    }
    try {
      final page = await context.read<Services>().emergency.hospitals(
        search: text,
        connected: widget.connectedOnly,
        count: 6,
      );
      if (!mounted || generation != _generation) return;
      setState(() {
        _found = page.items;
        _error = null;
      });
    } catch (e) {
      if (mounted && generation == _generation) setState(() => _error = ApiException.from(e).message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final value = widget.value;
    if (value != null) {
      final tone = Tone.of(context, AppColors.teal);
      return Container(
        padding: const EdgeInsets.fromLTRB(14, 6, 6, 6),
        decoration: BoxDecoration(
          color: tone.background,
          borderRadius: BorderRadius.circular(AppRadius.control),
          border: Border.all(color: tone.border),
        ),
        child: Row(
          spacing: 10,
          children: [
            Icon(Icons.local_hospital_outlined, size: 20, color: tone.text),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(value.name, style: theme.textTheme.titleSmall),
                  if (value.city != null) Text(value.city!, style: theme.textTheme.bodySmall),
                ],
              ),
            ),
            TextButton(onPressed: () => widget.onChanged(null), child: const Text('Change')),
          ],
        ),
      );
    }

    final found = _found;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextField(
          controller: _text,
          onChanged: _typed,
          autocorrect: false,
          textInputAction: TextInputAction.search,
          decoration: InputDecoration(
            labelText: 'Hospital',
            hintText: 'Type the name or the city',
            prefixIcon: const Icon(Icons.search),
            errorText: widget.errorText ?? _error,
          ),
        ),
        if (found != null && found.isEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              widget.connectedOnly && _text.text.trim().isEmpty
                  ? 'No hospital has staff accounts yet.'
                  : 'No hospital matches.',
              style: theme.textTheme.bodySmall,
            ),
          ),
        for (final h in found ?? const <Hospital>[])
          ListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 6),
            leading: const Icon(Icons.local_hospital_outlined),
            title: Text(h.name),
            subtitle: h.city == null ? null : Text(h.city!),
            trailing: h.staffCount > 0 ? Text(plural(h.staffCount, 'account')) : null,
            onTap: () {
              FocusManager.instance.primaryFocus?.unfocus();
              widget.onChanged(h);
            },
          ),
      ],
    );
  }
}
