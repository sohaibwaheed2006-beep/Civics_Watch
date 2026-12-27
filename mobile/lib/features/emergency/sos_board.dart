import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/formatters.dart';
import '../../models/emergency.dart';
import '../../services/emergency_service.dart';
import '../../services/services.dart';
import '../../state/emergency_state.dart';
import '../../ui/meta.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../common/note_sheet.dart';
import 'hospital_parts.dart';
import 'live_list.dart';
import 'sos_details.dart';

/// Calls for help, the most urgent first. A tap opens one.
class SosBoard extends StatefulWidget {
  const SosBoard({super.key, required this.viewer});
  final SosViewer viewer;

  @override
  State<SosBoard> createState() => _SosBoardState();
}

class _SosBoardState extends State<SosBoard> {
  bool _open = true;

  void _show(SosCall call) => Navigator.of(context, rootNavigator: true).push(
    MaterialPageRoute<void>(
      builder: (_) => SosCallScreen(call: call, viewer: widget.viewer),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final service = context.read<Services>().emergency;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 12,
      children: [
        PillTabs<bool>(
          tabs: const [PillTab(true, 'Open calls'), PillTab(false, 'Closed')],
          selected: (v) => v == _open,
          onChanged: (v) => setState(() => _open = v),
        ),
        LiveList<SosCall>(
          key: ValueKey(_open),
          step: 20,
          every: (_) => _open ? EmergencyState.live : const Duration(minutes: 1),
          errorTitle: 'The calls did not load',
          fetch: (count) => service.calls(open: _open, count: count),
          builder: (context, page, more) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 10,
            children: [
              if (page.items.isEmpty)
                Card(
                  child: EmptyState(
                    icon: _open ? Icons.check_circle_outline : Icons.history,
                    title: _open ? 'Nobody is waiting for help' : 'No closed calls yet',
                    message: !_open
                        ? 'Calls that were answered or cancelled are kept here.'
                        : widget.viewer == SosViewer.hospital
                        ? 'Keep the app open. A new call shows up here by itself, with a sound.'
                        : 'New calls show up here by themselves. The system gives each one to a hospital.',
                  ),
                ),
              for (final call in page.items)
                _CallCard(call, showHospital: widget.viewer == SosViewer.admin, onTap: () => _show(call)),
              ?more,
            ],
          ),
        ),
      ],
    );
  }
}

class _CallCard extends StatelessWidget {
  const _CallCard(this.call, {required this.showHospital, required this.onTap});
  final SosCall call;
  final bool showHospital;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    final text = call.summary ?? call.note;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: DecoratedBox(
          // How urgent it is, as a coloured edge.
          decoration: BoxDecoration(
            border: Border(left: BorderSide(color: call.urgency.color, width: 6)),
          ),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 14, 12, 14),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: 5,
                    children: [
                      Text(call.inShort, style: theme.textTheme.titleMedium),
                      if (text != null)
                        Text(
                          text,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.bodySmall?.copyWith(height: 1.4),
                        ),
                      Text(
                        [
                          call.citizenName,
                          if (showHospital) call.hospital?.name ?? 'no hospital',
                          formatRelative(call.createdAt),
                        ].join(' · '),
                        style: muted,
                      ),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          Pill(label: call.urgency.label, color: call.urgency.color, dense: true),
                          Pill(label: call.status.label, color: call.status.color, dense: true),
                        ],
                      ),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right, color: theme.colorScheme.onSurfaceVariant),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// One call on its own page, live while it is open.
class SosCallScreen extends StatefulWidget {
  const SosCallScreen({super.key, required this.call, required this.viewer});
  final SosCall call;
  final SosViewer viewer;

  @override
  State<SosCallScreen> createState() => _SosCallScreenState();
}

class _SosCallScreenState extends State<SosCallScreen> {
  late final EmergencyState _state = context.read<EmergencyState>();
  late final EmergencyService _service = context.read<Services>().emergency;
  late int _version;
  late SosCall _call = widget.call;
  bool _busy = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _version = _state.version;
    _state.addListener(_onState);
    _load();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _state.removeListener(_onState);
    super.dispose();
  }

  void _onState() {
    if (_state.version == _version) return;
    _version = _state.version;
    _load();
  }

  Future<void> _load() async {
    _timer?.cancel();
    try {
      final call = await _service.call(_call.id);
      if (!mounted) return;
      setState(() => _call = call);
    } catch (e) {
      if (!mounted) return;
      final status = ApiException.from(e).status;
      // It went to another hospital, by itself or by hand.
      if (!_busy && (status == 403 || status == 404)) return _leave('This call is with another hospital now.');
    }
    _timer?.cancel();
    if (_call.isOpen) _timer = Timer(EmergencyState.live, _load);
  }

  void _leave(String message) {
    // Only this page, not a sheet somebody opened on top of it.
    final route = ModalRoute.of(context);
    showSnack(context, message);
    if (route != null) Navigator.of(context).removeRoute(route);
  }

  /// Runs one change. The page and the lists load again either way, since
  /// somebody else may have been faster.
  Future<void> _change(Future<String> Function() change, {bool leaves = false}) async {
    setState(() => _busy = true);
    var left = false;
    try {
      final done = await change();
      if (!mounted) return;
      if (leaves) {
        left = true;
        _leave(done);
      } else {
        showSnack(context, done);
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted && !left) setState(() => _busy = false);
      await _state.changed();
    }
  }

  void _accept() => _change(() async {
    await _service.accept(_call.id);
    return '${_call.citizenName} has been told that you are helping.';
  });

  void _passOn() => _change(() => _service.passOn(_call.id), leaves: true);

  Future<void> _complete() async {
    final note = await askForNote(
      context,
      title: 'Close this SOS?',
      message: '${_call.citizenName} gets a notice that it is closed.',
      action: 'Close the SOS',
      label: 'Note for the caller (optional)',
      maxLength: 500,
    );
    if (note == null) return;
    await _change(() async {
      await _service.complete(_call.id, note: note.isEmpty ? null : note);
      return 'The SOS is closed. ${_call.citizenName} has been told.';
    });
  }

  Future<void> _move() async {
    final hospital = await showModalBottomSheet<Hospital>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const _MoveSheet(),
    );
    if (hospital == null) return;
    await _change(() async {
      await _service.assign(_call.id, hospital.id);
      return '${hospital.name} has the call now.';
    });
  }

  List<Widget> _actions() {
    if (!_call.isOpen) return const [];
    final close = OutlinedButton.icon(
      onPressed: _busy ? null : _complete,
      icon: const Icon(Icons.check_circle_outline, size: 19),
      label: const Text('Help was given'),
    );
    if (widget.viewer == SosViewer.admin) {
      return [
        OutlinedButton.icon(
          onPressed: _busy ? null : _move,
          icon: const Icon(Icons.swap_horiz, size: 19),
          label: const Text('Move to another hospital'),
        ),
        close,
      ];
    }
    return [
      if (_call.status == SosStatus.sent)
        SubmitButton(label: 'We will help', icon: Icons.volunteer_activism, busy: _busy, onPressed: _accept)
      else
        SubmitButton(label: 'Help was given', icon: Icons.check_circle_outline, busy: _busy, onPressed: _complete),
      HoldButton(label: 'Hold to pass it on', icon: Icons.swap_horiz, onConfirm: _busy ? null : _passOn),
    ];
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text('SOS #${_call.id}')),
    body: SafeArea(
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        child: SectionCard(
          child: SosDetails(call: _call, viewer: widget.viewer, actions: _actions()),
        ),
      ),
    ),
  );
}

class _MoveSheet extends StatefulWidget {
  const _MoveSheet();

  @override
  State<_MoveSheet> createState() => _MoveSheetState();
}

class _MoveSheetState extends State<_MoveSheet> {
  Hospital? _hospital;

  @override
  Widget build(BuildContext context) => SheetBody(
    title: 'Move to another hospital',
    message: 'Only hospitals with staff accounts can answer. The caller sees the change.',
    children: [
      HospitalPicker(value: _hospital, connectedOnly: true, onChanged: (h) => setState(() => _hospital = h)),
      const SizedBox(height: 16),
      SubmitButton(
        label: 'Move the call',
        onPressed: _hospital == null ? null : () => Navigator.pop(context, _hospital),
      ),
    ],
  );
}
