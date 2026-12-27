import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../models/emergency.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../state/emergency_state.dart';
import '../../state/phone_alerts.dart';
import '../../ui/device.dart';
import '../../ui/meta.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/motion.dart';
import '../../ui/widgets/skeleton.dart';
import '../common/phone_alerts_card.dart';
import 'alert_parts.dart';
import 'hospital_parts.dart';
import 'live_list.dart';
import 'my_sos.dart';
import 'sos_form.dart';

/// Alerts and what to do, hospitals nearby, and help with one button.
class CitizenEmergencyScreen extends StatefulWidget {
  const CitizenEmergencyScreen({super.key});

  @override
  State<CitizenEmergencyScreen> createState() => _CitizenEmergencyScreenState();
}

class _CitizenEmergencyScreenState extends State<CitizenEmergencyScreen> {
  final _form = GlobalKey();
  late final EmergencyState _state = context.read<EmergencyState>();
  LatLng? _place;
  NearHospital? _chosen;

  /// Where [_hospitals] were asked for.
  LatLng? _around;
  List<NearHospital>? _hospitals;
  Object? _hospitalsError;

  @override
  void initState() {
    super.initState();
    _state.addListener(_followCall);
    WidgetsBinding.instance.addPostFrameCallback((_) => _followCall());
    // Allowed before: find the place at once. Otherwise the button asks.
    locationIfAllowed().then((here) {
      if (mounted && here != null && _place == null) _setPlace(here);
    });
  }

  @override
  void dispose() {
    _state.removeListener(_followCall);
    super.dispose();
  }

  void _setPlace(LatLng place) {
    setState(() {
      _place = place;
      _chosen = null;
    });
    if (_state.now?.mySos == null) _loadHospitals(place);
  }

  /// With an open call, the hospitals around the call are the ones to show.
  void _followCall() {
    if (!mounted) return;
    final call = _state.now?.mySos;
    final around = call == null ? _place : LatLng(call.latitude, call.longitude);
    if (around != null && around != _around) _loadHospitals(around);
  }

  Future<void> _loadHospitals(LatLng around) async {
    setState(() {
      _around = around;
      _hospitals = null;
      _hospitalsError = null;
    });
    try {
      final found = await context.read<Services>().emergency.nearbyHospitals(around.latitude, around.longitude);
      if (mounted && around == _around) setState(() => _hospitals = found);
    } catch (e) {
      if (mounted && around == _around) setState(() => _hospitalsError = e);
    }
  }

  void _choose(NearHospital hospital) {
    setState(() => _chosen = hospital);
    // The end of the form: which hospital gets it, and the button.
    _showForm(1);
  }

  /// 0 puts the start of the form on the screen, 1 its end.
  void _showForm(double alignment) {
    final form = _form.currentContext;
    if (form == null) return;
    Scrollable.ensureVisible(
      form,
      alignment: alignment,
      duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 380),
      curve: Curves.easeOutCubic,
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<EmergencyState>();
    final user = context.watch<AuthController>().user;
    final now = state.now;
    final call = now?.mySos;
    if (user == null) return const Scaffold();
    return EmergencyPage(
      title: 'Emergency & SOS',
      onRefresh: _around == null ? null : () => _loadHospitals(_around!),
      children: [
        const EmergencyNumbers(),
        if (now == null && state.error != null)
          InfoBanner(
            kind: BannerKind.error,
            title: 'The SOS page did not load',
            message: 'Phone 1122 if you need help now. Then check your connection and try again.',
            actions: [
              FilledButton.tonalIcon(
                onPressed: state.refresh,
                icon: const Icon(Icons.refresh, size: 18),
                label: const Text('Try again'),
              ),
            ],
          )
        else if (now == null)
          const SkeletonPulse(
            child: Column(spacing: 12, children: [ReportTileSkeleton(), ReportTileSkeleton(), ReportTileSkeleton()]),
          )
        else ...[
          // An own call comes before everything else.
          if (call != null)
            MySos(call)
          else if (now.alerts.isNotEmpty)
            // The precautions are long. Nobody should have to look for the form.
            FilledButton.icon(
              onPressed: () => _showForm(0),
              icon: const Icon(Icons.arrow_downward, size: 19),
              label: const Text('Send an SOS'),
            ),
          ActiveAlerts(now.alerts),
          if (call == null)
            SosForm(
              key: _form,
              user: user,
              place: _place,
              onPlace: _setPlace,
              hospitals: _hospitals,
              chosen: _chosen,
              onClearChosen: () => setState(() => _chosen = null),
            ),
          SectionCard(
            title: 'Hospitals near you',
            icon: Icons.local_hospital_outlined,
            subtitle: 'Nearest first.',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _nearby(context, canChoose: call == null),
                const Divider(),
                const HospitalCredit(),
              ],
            ),
          ),
          if (context.select((PhoneAlerts a) => a.isMissing)) const PhoneAlertsCard(),
          const _EarlierCalls(),
          const AlertHistory(),
        ],
        const SafetyAdvice(),
      ],
    );
  }

  Widget _nearby(BuildContext context, {required bool canChoose}) {
    final hospitals = _hospitals;
    Widget text(String text) => Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Text(text, style: Theme.of(context).textTheme.bodyMedium?.copyWith(height: 1.4)),
    );
    if (_around == null) {
      return text('Press “Use my current location” or tap the map above, and the hospitals around you show up here.');
    }
    if (_hospitalsError != null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          text('The hospitals did not load. Phone 1122 if you need help now.'),
          OutlinedButton(onPressed: () => _loadHospitals(_around!), child: const Text('Try again')),
          const SizedBox(height: 12),
        ],
      );
    }
    if (hospitals == null) {
      return const Padding(
        padding: EdgeInsets.only(bottom: 12),
        child: SkeletonPulse(child: Column(spacing: 10, children: [ReportTileSkeleton(), ReportTileSkeleton()])),
      );
    }
    if (hospitals.isEmpty) return text('We know no hospital within 150 km of this place. Phone 1122.');
    return HospitalList(hospitals, chosenId: _chosen?.id, onChoose: canChoose ? _choose : null);
  }
}

class _EarlierCalls extends StatelessWidget {
  const _EarlierCalls();

  @override
  Widget build(BuildContext context) => LiveList<SosCall>(
    quiet: true,
    fetch: (count) => context.read<Services>().emergency.calls(open: false, count: count),
    builder: (context, page, more) => page.items.isEmpty
        ? const SizedBox.shrink()
        : SectionCard(
            title: 'Your earlier calls',
            icon: Icons.history,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (i, call) in page.items.indexed) ...[
                  if (i > 0) const Divider(),
                  HistoryRow(
                    icon: call.need.icon,
                    title: call.inShort,
                    subtitle: [formatDateTime(call.createdAt), ?call.hospital?.name].join(', '),
                    badge: Pill(label: call.status.label, color: call.status.color, dense: true),
                  ),
                ],
                if (more != null) ...[const SizedBox(height: 8), more],
              ],
            ),
          ),
  );
}
