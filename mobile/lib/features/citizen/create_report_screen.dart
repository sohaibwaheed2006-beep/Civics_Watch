// Report a problem, in two steps: take a photo, which the server reads and
// describes, then check the details and mark the place on the map.

import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/settings.dart';
import '../../models/ai.dart';
import '../../models/picked_photo.dart';
import '../../models/report.dart';
import '../../services/services.dart';
import '../../ui/device.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/category_grid.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/maps.dart';
import '../common/report_parts.dart';

enum _Step { photo, details }

/// Photo first: the photo suggests the kind of problem and a description, then
/// the citizen checks them and marks the spot on the map. The pin is always
/// placed by the citizen, never guessed.
class CreateReportScreen extends StatefulWidget {
  const CreateReportScreen({super.key, this.initialCategory});
  final ReportCategory? initialCategory;

  @override
  State<CreateReportScreen> createState() => _CreateReportScreenState();
}

class _CreateReportScreenState extends State<CreateReportScreen> {
  _Step _step = _Step.photo;
  PickedPhoto? _photo;
  String? _pickError;

  bool _reading = false;
  bool _readingSlowly = false;
  PhotoAnalysis? _problem; // PhotoRetake or PhotoUnavailable
  bool _suggested = false;
  Timer? _slowTimer;
  // Bumped to drop the answer for a photo the citizen has moved on from.
  int _readId = 0;

  final _scroll = ScrollController();
  final _form = GlobalKey<FormState>();
  final _locationKey = GlobalKey();
  late ReportCategory? _category = widget.initialCategory;
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _address = TextEditingController();
  LatLng? _pin;
  bool _findingAddress = false;
  bool _submitting = false;
  String? _categoryError;
  String? _pinError;
  String? _serverError;

  @override
  void dispose() {
    _slowTimer?.cancel();
    _scroll.dispose();
    _title.dispose();
    _description.dispose();
    _address.dispose();
    super.dispose();
  }

  void _goTo(_Step step) {
    _step = step;
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  // --- Photo -------------------------------------------------------------------

  Future<void> _pick(ImageSource source) async {
    setState(() => _pickError = null);
    final result = await pickPhoto(source);
    if (!mounted) return;
    if (result.error != null) {
      setState(() => _pickError = result.error);
    } else if (result.photo != null) {
      await _read(result.photo!);
    }
  }

  Future<void> _read(PickedPhoto photo) async {
    final services = context.read<Services>();
    final id = ++_readId;
    setState(() {
      _photo = photo;
      _problem = null;
      _pickError = null;
      _reading = true;
      _readingSlowly = false;
    });
    _slowTimer?.cancel();
    _slowTimer = Timer(const Duration(seconds: 8), () {
      if (mounted && _reading) setState(() => _readingSlowly = true);
    });

    final result = await services.ai.analyzePhoto(photo);
    if (!mounted || id != _readId) return;
    _slowTimer?.cancel();

    setState(() {
      _reading = false;
      switch (result) {
        case PhotoDetected(:final data):
          _suggested = true;
          _category = data.category;
          _title.text = data.title;
          _description.text = data.description;
          // A place name read from the photo (a sign, a shop) only goes into
          // the address box; the citizen still places the pin.
          final hint = data.locationHint;
          if (hint != null && hint.isNotEmpty && _address.text.isEmpty) _address.text = hint;
          _goTo(_Step.details);
        case PhotoRetake() || PhotoUnavailable():
          _problem = result;
      }
    });
  }

  /// Keep the photo and type the rest.
  void _fillInMyself() {
    _slowTimer?.cancel();
    _readId++;
    setState(() {
      _reading = false;
      _problem = null;
      _suggested = false;
      _goTo(_Step.details);
    });
  }

  void _startAgain() {
    _readId++;
    setState(() {
      _photo = null;
      _problem = null;
      _suggested = false;
      _serverError = null;
      _categoryError = null;
      _pinError = null;
      _pin = null;
      _title.clear();
      _description.clear();
      _address.clear();
      _category = widget.initialCategory;
      _goTo(_Step.photo);
    });
  }

  // --- Details -------------------------------------------------------------------

  Future<void> _movePin(LatLng point) async {
    setState(() {
      _pin = point;
      _pinError = null;
    });
    final address = await context.read<Services>().geocoding.reverse(point.latitude, point.longitude);
    // The pin may have moved again while the address was looked up.
    if (address != null && mounted && _pin == point) setState(() => _address.text = address);
  }

  Future<void> _findAddress() async {
    final text = _address.text.trim();
    if (text.length < 3) return;
    setState(() => _findingAddress = true);
    final point = await context.read<Services>().geocoding.search(text);
    if (!mounted) return;
    setState(() => _findingAddress = false);
    if (point == null) {
      showSnack(context, 'That address was not found. Tap the map to place the pin.', error: true);
    } else {
      setState(() {
        _pin = point;
        _pinError = null;
      });
    }
  }

  Future<void> _submit() async {
    final category = _category;
    final pin = _pin;
    setState(() {
      _serverError = null;
      _categoryError = category == null ? 'Choose what kind of issue it is.' : null;
      _pinError = pin == null ? 'Place the pin on the map at the exact spot of the issue.' : null;
    });
    final fieldsOk = _form.currentState!.validate();
    if (category == null || !fieldsOk) {
      _scroll.animateTo(0, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
      return;
    }
    if (pin == null) {
      Scrollable.ensureVisible(_locationKey.currentContext!, duration: const Duration(milliseconds: 300));
      return;
    }

    // Title and description may be left blank; the photo says the most, and
    // the server needs something in both.
    final title = _title.text.trim().isEmpty ? category.label : _title.text.trim();
    final description = _description.text.trim().isEmpty ? 'See the attached photo.' : _description.text.trim();

    setState(() => _submitting = true);
    try {
      final result = await context.read<Services>().reports.create(
        title: title,
        description: description,
        category: category,
        latitude: pin.latitude,
        longitude: pin.longitude,
        address: _address.text,
        photo: _photo,
      );
      if (!mounted) return;
      if (result.photoError != null) {
        showSnack(
          context,
          'Report submitted, but the photo could not be uploaded: ${ApiException.from(result.photoError!).message}',
          error: true,
        );
      } else {
        showSnack(context, 'Report submitted! We will tell you when something changes.');
      }
      context.pushReplacement('/citizen/report/${result.report.id}');
    } catch (e) {
      if (mounted) {
        setState(() => _serverError = ApiException.from(e).message);
        _scroll.animateTo(0, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  // --- Layout --------------------------------------------------------------------

  @override
  Widget build(BuildContext context) {
    final details = _step == _Step.details;
    return PopScope(
      // Back on the details goes to the photo, not out of the form.
      canPop: !details,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !_submitting) setState(() => _goTo(_Step.photo));
      },
      child: Scaffold(
        appBar: AppBar(title: const Text('Report an issue')),
        body: Column(
          children: [
            _StepIndicator(step: _step),
            Expanded(
              child: SingleChildScrollView(
                controller: _scroll,
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
                child: details ? _buildDetails(context) : _buildPhoto(context),
              ),
            ),
            if (details)
              ActionBar(
                children: [
                  SubmitButton(
                    label: 'Confirm & submit report',
                    icon: Icons.send,
                    busy: _submitting,
                    onPressed: _submit,
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildPhoto(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;
    final photo = _photo;
    final problem = _problem;

    if (_reading && photo != null) {
      return SectionCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _PhotoPreview(photo),
            const SizedBox(height: 18),
            ClipRRect(borderRadius: BorderRadius.circular(3), child: const LinearProgressIndicator(minHeight: 6)),
            const SizedBox(height: 14),
            Semantics(
              liveRegion: true,
              child: Text('Checking your photo…', textAlign: TextAlign.center, style: theme.textTheme.titleMedium),
            ),
            const SizedBox(height: 4),
            Text(
              _readingSlowly
                  ? 'Still working. The server may be starting up, which can take up to a minute the first time.'
                  : 'We look for the kind of issue, so you have less to type.',
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyMedium?.copyWith(color: muted),
            ),
            const SizedBox(height: 16),
            OutlinedButton(onPressed: _fillInMyself, child: const Text('Fill in the details myself')),
          ],
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (photo != null) ...[
          SectionCard(
            title: 'Your photo',
            icon: Icons.image_outlined,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _PhotoPreview(photo),
                const SizedBox(height: 14),
                if (problem != null) ...[
                  InfoBanner(
                    kind: BannerKind.warning,
                    title: problem is PhotoRetake
                        ? "We couldn't detect an issue in this photo"
                        : "We couldn't check your photo just now",
                    message: switch (problem) {
                      PhotoRetake(:final reason) || PhotoUnavailable(:final reason) => reason,
                      PhotoDetected() => '',
                    },
                  ),
                  const SizedBox(height: 12),
                  if (problem is PhotoUnavailable) ...[
                    SubmitButton(label: 'Try again', icon: Icons.refresh, onPressed: () => _read(photo)),
                    const SizedBox(height: 10),
                  ],
                  OutlinedButton(
                    onPressed: _fillInMyself,
                    child: Text(
                      problem is PhotoRetake ? 'Use it anyway and fill in the details' : 'Fill in the details myself',
                    ),
                  ),
                ] else
                  // Back from the details: the photo and everything typed are kept.
                  FilledButton(
                    onPressed: () => setState(() => _goTo(_Step.details)),
                    child: const Text('Keep this photo'),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 14),
        ],
        if (_pickError != null) ...[
          InfoBanner(kind: BannerKind.error, message: _pickError!),
          const SizedBox(height: 14),
        ],
        SectionCard(
          title: photo == null ? 'Take or upload a photo of the issue' : 'Use a different photo',
          icon: Icons.photo_camera_outlined,
          subtitle:
              'Get close enough that the issue fills most of the picture. '
              'We suggest the category and details; you mark the spot on the map.',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _BigChoice(
                icon: Icons.photo_camera,
                title: problem is PhotoRetake ? 'Retake the photo' : 'Take a photo',
                subtitle: 'Use your camera',
                primary: true,
                onTap: () => _pick(ImageSource.camera),
              ),
              const SizedBox(height: 10),
              _BigChoice(
                icon: Icons.photo_library_outlined,
                title: 'Choose from gallery',
                subtitle: 'Pick an existing photo',
                onTap: () => _pick(ImageSource.gallery),
              ),
              const SizedBox(height: 12),
              Text(
                'JPG, PNG or WebP, up to 5 MB',
                textAlign: TextAlign.center,
                style: theme.textTheme.labelSmall?.copyWith(color: muted),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildDetails(BuildContext context) {
    final theme = Theme.of(context);
    final settings = context.read<AppSettings>();
    final photo = _photo;

    Widget fieldError(String text) => Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Semantics(
        liveRegion: true,
        child: Text(
          text,
          style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.error, fontWeight: FontWeight.w600),
        ),
      ),
    );

    return Form(
      key: _form,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_serverError != null) ...[
            InfoBanner(kind: BannerKind.error, title: 'Your report was not sent', message: _serverError!),
            const SizedBox(height: 14),
          ],
          if (_suggested) ...[
            const InfoBanner(
              kind: BannerKind.info,
              title: 'Filled in from your photo',
              message: 'Review everything below and edit anything that looks off, then confirm.',
            ),
            const SizedBox(height: 14),
          ],
          SectionCard(
            title: '1. Issue & photo',
            icon: Icons.report_outlined,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (photo != null) ...[_PhotoPreview(photo), const SizedBox(height: 16)],
                Text('Category', style: theme.textTheme.labelLarge),
                const SizedBox(height: 8),
                if (_categoryError != null) fieldError(_categoryError!),
                CategoryPicker(
                  selected: _category,
                  onChanged: (c) => setState(() {
                    _category = c;
                    _categoryError = null;
                  }),
                ),
                const SizedBox(height: 18),
                TextFormField(
                  controller: _title,
                  maxLength: 200,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    labelText: 'Title (optional)',
                    hintText: 'Deep pothole near the school gate',
                    counterText: '',
                  ),
                  validator: (v) {
                    final t = v?.trim() ?? '';
                    return t.isNotEmpty && t.length < 3 ? 'Use at least 3 characters, or leave it blank.' : null;
                  },
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _description,
                  maxLength: 5000,
                  minLines: 3,
                  maxLines: 6,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    labelText: 'Description (optional)',
                    hintText: 'What should the crew know?',
                    alignLabelWithHint: true,
                    counterText: '',
                  ),
                  validator: (v) {
                    final t = v?.trim() ?? '';
                    return t.isNotEmpty && t.length < 5 ? 'Use at least 5 characters, or leave it blank.' : null;
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          SectionCard(
            key: _locationKey,
            title: '2. Location',
            icon: Icons.place_outlined,
            subtitle: 'Zoom in and tap the map at the exact spot, or type the address and tap search.',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (_pinError != null) fieldError(_pinError!),
                LocationPicker(
                  value: _pin,
                  onChanged: _movePin,
                  fallbackCenter: LatLng(settings.mapLat, settings.mapLng),
                  fallbackZoom: settings.mapZoom,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _address,
                  maxLength: 500,
                  textInputAction: TextInputAction.search,
                  onFieldSubmitted: (_) => _findAddress(),
                  decoration: InputDecoration(
                    labelText: 'Street address or landmark',
                    counterText: '',
                    suffixIcon: _findingAddress
                        ? const Padding(
                            padding: EdgeInsets.all(14),
                            child: SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2)),
                          )
                        : IconButton(
                            tooltip: 'Find this address on the map',
                            icon: const Icon(Icons.search),
                            onPressed: _findAddress,
                          ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          TextButton.icon(
            onPressed: _submitting ? null : _startAgain,
            icon: const Icon(Icons.refresh, size: 18),
            label: const Text('Start over'),
          ),
        ],
      ),
    );
  }
}

/// Numbered dots: "1 Photo" and "2 Review & confirm".
class _StepIndicator extends StatelessWidget {
  const _StepIndicator({required this.step});
  final _Step step;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    Widget dot(int n, String label, {required bool active, required bool done}) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        AnimatedContainer(
          duration: const Duration(milliseconds: 260),
          width: 26,
          height: 26,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: active || done ? scheme.primary : scheme.surfaceContainerHighest,
          ),
          child: done
              ? Icon(Icons.check, size: 15, color: scheme.onPrimary)
              : Text(
                  '$n',
                  textScaler: TextScaler.noScaling,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: active ? scheme.onPrimary : scheme.onSurfaceVariant,
                  ),
                ),
        ),
        const SizedBox(width: 7),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.labelLarge?.copyWith(color: active ? scheme.primary : scheme.onSurfaceVariant),
          ),
        ),
      ],
    );
    final details = step == _Step.details;
    return Semantics(
      label: 'Step ${step.index + 1} of 2',
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
        child: LayoutBuilder(
          builder: (context, constraints) => Row(
            children: [
              ConstrainedBox(
                constraints: BoxConstraints(maxWidth: constraints.maxWidth * 0.32),
                child: dot(1, 'Photo', active: !details, done: details),
              ),
              Expanded(
                child: Container(
                  height: 2,
                  margin: const EdgeInsets.symmetric(horizontal: 10),
                  color: details ? scheme.primary : scheme.outlineVariant,
                ),
              ),
              ConstrainedBox(
                constraints: BoxConstraints(maxWidth: constraints.maxWidth * 0.6),
                child: dot(2, 'Review & confirm', active: details, done: false),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PhotoPreview extends StatelessWidget {
  const _PhotoPreview(this.photo);
  final PickedPhoto photo;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(AppRadius.control),
    child: AspectRatio(
      aspectRatio: 16 / 10,
      child: Image.memory(photo.bytes, fit: BoxFit.cover, semanticLabel: 'Your photo'),
    ),
  );
}

class _BigChoice extends StatelessWidget {
  const _BigChoice({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
    this.primary = false,
  });
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  final bool primary;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = theme.colorScheme.primary;
    return Semantics(
      button: true,
      child: Material(
        color: primary ? color.withValues(alpha: 0.08) : theme.colorScheme.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(
            color: primary ? color.withValues(alpha: 0.5) : theme.colorScheme.outlineVariant,
            width: 1.5,
          ),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 20),
            child: Row(
              children: [
                Icon(icon, size: 32, color: color),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title, style: theme.textTheme.titleSmall?.copyWith(fontSize: 15)),
                      const SizedBox(height: 2),
                      Text(
                        subtitle,
                        style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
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
