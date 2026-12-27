// One work order: start it, get directions, and finish it with a note and a
// photo of the repair.

import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/permissions.dart';
import '../../models/picked_photo.dart';
import '../../models/report.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../ui/device.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/async_loader.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';
import '../../ui/widgets/maps.dart';
import '../common/note_sheet.dart';
import '../common/report_parts.dart';

class WorkerOrderDetailScreen extends StatefulWidget {
  const WorkerOrderDetailScreen({super.key, required this.id});
  final int id;

  @override
  State<WorkerOrderDetailScreen> createState() => _WorkerOrderDetailScreenState();
}

class _WorkerOrderDetailScreenState extends State<WorkerOrderDetailScreen> {
  final _loader = GlobalKey<AsyncLoaderState<ReportDetail>>();
  bool _busy = false;

  Future<void> _run(Future<void> Function(Services services) action, String done) async {
    setState(() => _busy = true);
    try {
      await action(context.read<Services>());
      if (!mounted) return;
      showSnack(context, done);
      await _loader.currentState?.reload();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _start(Report report) => _run(
    (s) => s.reports.updateStatus(report.id, ReportStatus.inProgress, note: 'Field technician started the work.'),
    'Work started. The citizen can see you are on it.',
  );

  Future<void> _finish(Report report) async {
    final result = await showModalBottomSheet<_Finished>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const _FinishSheet(),
    );
    if (result == null || !mounted) return;
    await _run((s) async {
      // The photo goes first: the server compares the newest photo with the
      // original when the job is closed.
      if (result.photo != null) await s.reports.uploadPhoto(report.id, result.photo!);
      await s.reports.updateStatus(report.id, ReportStatus.resolved, note: result.note);
    }, 'Work order completed. The citizen has been told.');
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    return Scaffold(
      appBar: AppBar(leading: backTo(context, '/worker/orders'), title: Text('Order #${widget.id}')),
      body: AsyncLoader<ReportDetail>(
        key: _loader,
        load: () => context.read<Services>().reports.detail(widget.id),
        errorTitle: 'Could not load this work order',
        builder: (context, detail, reload) {
          final report = detail.report;
          final next = workerTransitions(user, report);
          return ReportPage(
            detail: detail,
            onRefresh: reload,
            sections: [
              if (report.status == ReportStatus.resolved) ResolvedBanner(report: report),
              if (report.resolutionFlaggedForReview)
                InfoBanner(
                  kind: BannerKind.warning,
                  title: 'Fix photo flagged for review',
                  message:
                      '${report.resolutionReviewReason ?? 'The last photo does not clearly show the repair.'} '
                      'An administrator will check it.',
                ),
              TimelineCard(detail: detail),
              LocationCard(report: report, title: 'Field location', showDirections: false),
              PhotosCard(photos: detail.photos, category: report.category),
              ResponseCard(report: report, title: 'Assignment'),
            ],
            actions: [
              OutlinedButton.icon(
                onPressed: () => openInMaps(context, report.latitude, report.longitude, directions: true),
                icon: const Icon(Icons.navigation_outlined, size: 18),
                label: const Text('Directions'),
              ),
              if (next.contains(ReportStatus.inProgress))
                SubmitButton(
                  label: 'Start work',
                  icon: Icons.construction,
                  busy: _busy,
                  onPressed: () => _start(report),
                ),
              if (next.contains(ReportStatus.resolved))
                SubmitButton(
                  label: 'Mark completed',
                  icon: Icons.check_circle_outline,
                  busy: _busy,
                  onPressed: () => _finish(report),
                ),
            ],
          );
        },
      ),
    );
  }
}

class _Finished {
  const _Finished(this.note, this.photo);
  final String note;
  final PickedPhoto? photo;
}

class _FinishSheet extends StatefulWidget {
  const _FinishSheet();

  @override
  State<_FinishSheet> createState() => _FinishSheetState();
}

class _FinishSheetState extends State<_FinishSheet> {
  final _note = TextEditingController();
  PickedPhoto? _photo;
  String? _photoError;
  String? _noteError;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _pick(ImageSource source) async {
    final result = await pickPhoto(source);
    if (!mounted) return;
    setState(() {
      if (result.photo != null) _photo = result.photo;
      _photoError = result.error;
    });
  }

  void _finish() {
    final note = _note.text.trim();
    if (note.isEmpty) {
      setState(() => _noteError = 'Describe the work you did to fix the problem.');
      return;
    }
    Navigator.pop(context, _Finished(note, _photo));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final photo = _photo;
    return SheetBody(
      title: 'Complete work order',
      message: 'Log what you did. The citizen sees your notes and the photo of the fix.',
      children: [
        if (photo != null)
          Stack(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(AppRadius.control),
                child: AspectRatio(
                  aspectRatio: 16 / 10,
                  child: Image.memory(photo.bytes, fit: BoxFit.cover, semanticLabel: 'Photo of the fix'),
                ),
              ),
              Positioned(
                right: 8,
                top: 8,
                child: MapButton(
                  icon: Icons.close,
                  tooltip: 'Remove photo',
                  onPressed: () => setState(() => _photo = null),
                ),
              ),
            ],
          )
        else ...[
          Text('Photo of the fix (recommended)', style: theme.textTheme.labelLarge),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => _pick(ImageSource.camera),
                  icon: const Icon(Icons.photo_camera_outlined, size: 18),
                  label: const Text('Camera'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => _pick(ImageSource.gallery),
                  icon: const Icon(Icons.photo_library_outlined, size: 18),
                  label: const Text('Gallery'),
                ),
              ),
            ],
          ),
        ],
        if (_photoError != null) ...[
          const SizedBox(height: 10),
          InfoBanner(kind: BannerKind.error, message: _photoError!),
        ],
        const SizedBox(height: 18),
        TextField(
          controller: _note,
          maxLength: 1000,
          minLines: 3,
          maxLines: 6,
          textCapitalization: TextCapitalization.sentences,
          onChanged: (_) {
            if (_noteError != null) setState(() => _noteError = null);
          },
          decoration: InputDecoration(
            labelText: 'Resolution notes',
            hintText: 'Cleared the blocked drain and re-levelled the asphalt patch.',
            alignLabelWithHint: true,
            errorText: _noteError,
          ),
        ),
        const SizedBox(height: 10),
        HoldButton(label: 'Hold to complete the order', icon: Icons.check, tone: HoldTone.primary, onConfirm: _finish),
      ],
    );
  }
}
