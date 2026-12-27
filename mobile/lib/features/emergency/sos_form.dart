import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/settings.dart';
import '../../models/emergency.dart';
import '../../models/user.dart';
import '../../services/services.dart';
import '../../state/emergency_state.dart';
import '../../ui/meta.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';
import '../../ui/widgets/maps.dart';
import 'alert_parts.dart';

/// The rules of the server (app/schemas/emergency.py) for a phone number.
String? sosPhoneError(String text) {
  final phone = text.trim();
  if (phone.length < 5) return 'Type a phone number the hospital can call';
  if (phone.length > 32) return 'This number is too long';
  if (!RegExp(r'^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$').hasMatch(phone)) return 'Use only digits, spaces and +';
  return null;
}

/// A call for medical help. As few taps as possible, and nothing sent by
/// accident.
class SosForm extends StatefulWidget {
  const SosForm({
    super.key,
    required this.user,
    required this.place,
    required this.onPlace,
    required this.hospitals,
    required this.chosen,
    required this.onClearChosen,
  });

  final User user;
  final LatLng? place;
  final ValueChanged<LatLng> onPlace;

  /// Null until the hospitals around the place are known.
  final List<NearHospital>? hospitals;
  final NearHospital? chosen;
  final VoidCallback onClearChosen;

  @override
  State<SosForm> createState() => _SosFormState();
}

class _SosFormState extends State<SosForm> {
  static const _maxPeople = 500;

  late final _phone = TextEditingController(text: widget.user.phone ?? '');
  final _people = TextEditingController(text: '1');
  final _note = TextEditingController();
  SosNeed? _need;

  /// Messages show up once somebody tried to send, and go as they are fixed.
  bool _checked = false;
  bool _sending = false;
  bool _slow = false;
  String? _failed;
  Timer? _slowTimer;

  int get _count => int.tryParse(_people.text) ?? 0;
  String? get _needError => _need == null ? 'Choose what happened' : null;
  String? get _peopleError => _count < 1 ? 'At least 1' : (_count > _maxPeople ? 'At most $_maxPeople' : null);
  String? get _placeError => widget.place == null ? 'Show where you are' : null;
  bool get _complete =>
      _needError == null && _peopleError == null && _placeError == null && sosPhoneError(_phone.text) == null;

  @override
  void dispose() {
    _slowTimer?.cancel();
    _phone.dispose();
    _people.dispose();
    _note.dispose();
    super.dispose();
  }

  bool _canStart() {
    FocusManager.instance.primaryFocus?.unfocus();
    if (!_checked) setState(() => _checked = true);
    return _complete;
  }

  void _addPeople(int change) => setState(() => _people.text = '${(_count + change).clamp(1, _maxPeople)}');

  Future<void> _send() async {
    final service = context.read<Services>().emergency;
    final state = context.read<EmergencyState>();
    setState(() {
      _sending = true;
      _failed = null;
    });
    // Nobody should wait for a slow connection in an emergency.
    _slowTimer = Timer(const Duration(seconds: 4), () {
      if (mounted) setState(() => _slow = true);
    });
    String? failed;
    try {
      final note = _note.text.trim();
      await service.sendSos(
        need: _need!,
        people: _count,
        phone: _phone.text.trim(),
        note: note.isEmpty ? null : note,
        latitude: widget.place!.latitude,
        longitude: widget.place!.longitude,
        hospitalId: widget.chosen?.id,
      );
      unawaited(HapticFeedback.heavyImpact());
    } catch (e) {
      failed = ApiException.from(e).message;
    }
    // Also after an error: the call may have arrived although the answer got
    // lost. Then this form gives way to the open call.
    await state.changed();
    _slowTimer?.cancel();
    if (!mounted) return;
    setState(() {
      _sending = false;
      _slow = false;
      _failed = failed;
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final settings = context.read<AppSettings>();
    final hospitals = widget.hospitals;
    final label = theme.textTheme.titleSmall;
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, height: 1.4);

    Widget? error(String? text) => !_checked || text == null
        ? null
        : Text(text, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.error));

    return SectionCard(
      title: 'Send an SOS to a hospital',
      icon: Icons.sos,
      subtitle:
          'The nearest hospital that answers here gets it at once. '
          'If it is busy or does not answer, the next one gets it.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 18,
        children: [
          if (widget.user.isDemo)
            const InfoBanner(
              kind: BannerKind.warning,
              title: 'This is a demo account',
              message:
                  'No real hospital gets this SOS, only the demo hospital, and other testers can read it. '
                  'In a real emergency phone 1122.',
            ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 8,
            children: [
              Text('What happened?', style: label),
              for (final pair in [SosNeed.values.sublist(0, 2), SosNeed.values.sublist(2)])
                IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: 8,
                    children: [
                      for (final need in pair)
                        Expanded(
                          child: _NeedButton(need, selected: need == _need, onTap: () => setState(() => _need = need)),
                        ),
                    ],
                  ),
                ),
              ?error(_needError),
            ],
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 8,
            children: [
              Text('How many people?', style: label),
              Row(
                spacing: 8,
                children: [
                  IconButton.outlined(
                    tooltip: 'One person less',
                    onPressed: _count > 1 ? () => _addPeople(-1) : null,
                    icon: const Icon(Icons.remove),
                  ),
                  SizedBox(
                    width: 84,
                    child: TextField(
                      controller: _people,
                      textAlign: TextAlign.center,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(3)],
                      onChanged: (_) => setState(() {}),
                      style: theme.textTheme.titleMedium,
                      decoration: const InputDecoration(contentPadding: EdgeInsets.symmetric(vertical: 12)),
                    ),
                  ),
                  IconButton.outlined(
                    tooltip: 'One person more',
                    onPressed: _count < _maxPeople ? () => _addPeople(1) : null,
                    icon: const Icon(Icons.add),
                  ),
                ],
              ),
              ?error(_peopleError),
            ],
          ),
          TextField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            autofillHints: const [AutofillHints.telephoneNumber],
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              labelText: 'Your phone number',
              helperText: 'The hospital calls you on this number',
              prefixIcon: const Icon(Icons.phone_outlined),
              errorText: _checked ? sosPhoneError(_phone.text) : null,
            ),
          ),
          TextField(
            controller: _note,
            maxLength: 1000,
            minLines: 2,
            maxLines: 5,
            textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(
              labelText: 'Note for the hospital (optional)',
              hintText: 'For example: my father is bleeding. Urdu is fine too.',
              alignLabelWithHint: true,
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 8,
            children: [
              Text('Where are you?', style: label),
              LocationPicker(
                value: widget.place,
                onChanged: widget.onPlace,
                fallbackCenter: LatLng(settings.mapLat, settings.mapLng),
                fallbackZoom: settings.mapZoom,
                height: 240,
                pins: [
                  for (final h in hospitals ?? const <NearHospital>[])
                    if (h.answersHere)
                      Marker(
                        point: LatLng(h.latitude, h.longitude),
                        width: 32,
                        height: 32,
                        child: MapPin(
                          color: h.id == widget.chosen?.id ? AppColors.rose : AppColors.emerald,
                          icon: Icons.local_hospital,
                        ),
                      ),
                ],
              ),
              if (widget.place != null)
                Text('Green crosses are hospitals that answer here. Tap the map to move your pin.', style: muted),
              ?error(_placeError),
            ],
          ),
          if (widget.place != null) _goesTo(context),
          if (_failed != null)
            InfoBanner(
              kind: BannerKind.error,
              title: 'Your SOS was not sent. Phone 1122 now.',
              message: _failed!,
              actions: const [_Call1122()],
            ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 8,
            children: [
              HoldButton(
                label: _sending ? 'Sending your SOS' : 'Hold to send the SOS',
                holdingLabel: 'Keep holding to send…',
                icon: Icons.sos,
                tone: HoldTone.sos,
                busy: _sending,
                canStart: _canStart,
                onConfirm: _send,
              ),
              Semantics(
                liveRegion: true,
                child: Text(
                  _slow
                      ? 'This takes longer than usual. Do not wait for it: phone 1122.'
                      : _checked && !_complete
                      ? 'Fill in what is marked in red first.'
                      : 'Press for one second, so it is never sent by accident.',
                  textAlign: TextAlign.center,
                  style: _slow || (_checked && !_complete)
                      ? muted?.copyWith(color: theme.colorScheme.error, fontWeight: FontWeight.w600)
                      : muted,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// Which hospital will get it, or a warning when none will.
  Widget _goesTo(BuildContext context) {
    final chosen = widget.chosen;
    final hospitals = widget.hospitals;
    if (chosen != null) {
      return InfoBanner(
        kind: BannerKind.info,
        icon: Icons.local_hospital_outlined,
        message: 'Goes to ${chosen.name}, ${formatDistance(chosen.distanceKm)} away.',
        actions: [TextButton(onPressed: widget.onClearChosen, child: const Text('Let the system choose'))],
      );
    }
    if (hospitals == null) return const SizedBox.shrink();
    final nearest = hospitals.where((h) => h.answersHere).firstOrNull;
    if (nearest == null) {
      return const InfoBanner(
        kind: BannerKind.warning,
        title: 'No hospital near you answers here yet. Phone 1122.',
        message: 'An SOS from here would only reach the CivicWatch administrators.',
        actions: [_Call1122()],
      );
    }
    return InfoBanner(
      kind: BannerKind.info,
      icon: Icons.local_hospital_outlined,
      message: 'The nearest hospital that answers here is ${nearest.name}, ${formatDistance(nearest.distanceKm)} away.',
    );
  }
}

class _Call1122 extends StatelessWidget {
  const _Call1122();

  @override
  Widget build(BuildContext context) => FilledButton.icon(
    style: FilledButton.styleFrom(backgroundColor: const Color(0xFFC8193F), foregroundColor: Colors.white),
    onPressed: () => callNumber(context, '1122'),
    icon: const Icon(Icons.phone_in_talk, size: 18),
    label: const Text('Call 1122'),
  );
}

class _NeedButton extends StatelessWidget {
  const _NeedButton(this.need, {required this.selected, required this.onTap});
  final SosNeed need;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final tone = Tone.of(context, AppColors.rose);
    return Semantics(
      button: true,
      selected: selected,
      inMutuallyExclusiveGroup: true,
      child: Material(
        color: selected ? Color.alphaBlend(tone.background, scheme.surface) : scheme.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.control),
          side: BorderSide(color: selected ? scheme.error : scheme.outlineVariant, width: selected ? 1.6 : 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () {
            HapticFeedback.selectionClick();
            onTap();
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 14),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              spacing: 7,
              children: [
                Icon(need.icon, size: 27, color: selected ? scheme.error : scheme.onSurfaceVariant),
                Text(
                  need.label,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.labelLarge?.copyWith(color: selected ? tone.text : null),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
