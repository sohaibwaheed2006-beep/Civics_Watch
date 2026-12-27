// One of the citizen's own reports: how far it is, and what they can do.
// Withdraw it before anybody looked at it, reopen it when the repair did not
// help, or rate the repair.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../core/permissions.dart';
import '../../models/report.dart';
import '../../models/review.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../ui/widgets/async_loader.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../../ui/widgets/skeleton.dart';
import '../common/note_sheet.dart';
import '../common/report_parts.dart';

class CitizenReportDetailScreen extends StatefulWidget {
  const CitizenReportDetailScreen({super.key, required this.id});
  final int id;

  @override
  State<CitizenReportDetailScreen> createState() => _CitizenReportDetailScreenState();
}

class _CitizenReportDetailScreenState extends State<CitizenReportDetailScreen> {
  final _loader = GlobalKey<AsyncLoaderState<ReportDetail>>();
  bool _busy = false;

  Future<void> _withdraw(Report report) async {
    setState(() => _busy = true);
    try {
      await context.read<Services>().reports.delete(report.id);
      if (!mounted) return;
      showSnack(context, 'Your report has been withdrawn.');
      context.canPop() ? context.pop() : context.go('/citizen/reports');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reopen(Report report) async {
    final note = await askForNote(
      context,
      title: 'Reopen this report?',
      message: 'It goes back to the city, and the field worker is notified.',
      label: "What's still wrong? (optional)",
      action: 'Reopen report',
    );
    if (note == null || !mounted) return;
    setState(() => _busy = true);
    try {
      await context.read<Services>().reports.updateStatus(report.id, ReportStatus.reopened, note: note);
      if (!mounted) return;
      showSnack(context, 'Report reopened. The city has been notified.');
      await _loader.currentState?.reload();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    return Scaffold(
      appBar: AppBar(leading: backTo(context, '/citizen/reports'), title: Text('Report #${widget.id}')),
      body: AsyncLoader<ReportDetail>(
        key: _loader,
        load: () => context.read<Services>().reports.detail(widget.id),
        errorTitle: 'Could not load this report',
        builder: (context, detail, reload) {
          final report = detail.report;
          return ReportPage(
            detail: detail,
            onRefresh: reload,
            sections: [
              if (report.status == ReportStatus.resolved) ResolvedBanner(report: report),
              TimelineCard(detail: detail),
              if (canRateWorker(user, report))
                _RateWorkerCard(reportId: report.id, workerName: report.assignedWorkerName),
              PhotosCard(photos: detail.photos, category: report.category),
              LocationCard(report: report),
              ResponseCard(report: report),
            ],
            actions: [
              if (canReopen(user, report))
                OutlinedButton.icon(
                  onPressed: _busy ? null : () => _reopen(report),
                  icon: const Icon(Icons.replay, size: 18),
                  label: const Text('Not fixed? Reopen'),
                ),
              if (canWithdraw(user, report))
                HoldButton(
                  label: 'Hold to withdraw',
                  icon: Icons.delete_outline,
                  busy: _busy,
                  onConfirm: () => _withdraw(report),
                ),
            ],
          );
        },
      ),
    );
  }
}

/// How well the repair was done, on a five-step scale. Can be changed later.
class _RateWorkerCard extends StatefulWidget {
  const _RateWorkerCard({required this.reportId, this.workerName});
  final int reportId;
  final String? workerName;

  @override
  State<_RateWorkerCard> createState() => _RateWorkerCardState();
}

class _RateWorkerCardState extends State<_RateWorkerCard> {
  static const _scale = ['Poor', 'Fair', 'OK', 'Good', 'Great'];

  final _comment = TextEditingController();
  Review? _existing;
  int _rating = 0;
  bool _loading = true;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final review = await context.read<Services>().reviews.mine(widget.reportId);
      if (!mounted) return;
      setState(() {
        _existing = review;
        _rating = review?.rating ?? 0;
        _comment.text = review?.comment ?? '';
      });
    } catch (_) {
      // No rating yet, or not allowed; the form still works.
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _submit() async {
    setState(() => _saving = true);
    try {
      final review = await context.read<Services>().reviews.submit(widget.reportId, _rating, comment: _comment.text);
      if (!mounted) return;
      setState(() => _existing = review);
      showSnack(context, 'Thanks for rating the field worker.');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final existing = _existing;
    return SectionCard(
      title: 'Rate ${widget.workerName ?? 'the field worker'}',
      icon: Icons.thumb_up_outlined,
      subtitle: existing == null
          ? 'Your rating helps the city keep track of the quality of repairs.'
          : 'You rated this on ${formatDate(existing.updatedAt)}. You can change it.',
      child: _loading
          ? const SkeletonPulse(child: SkeletonBox(height: 46))
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                PillTabs<int>(
                  tabs: [for (final (i, label) in _scale.indexed) PillTab(i + 1, label)],
                  selected: (v) => v == _rating,
                  onChanged: (v) => setState(() => _rating = v),
                  minSlot: 56,
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _comment,
                  maxLength: 1000,
                  minLines: 2,
                  maxLines: 4,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    labelText: 'Comment (optional)',
                    hintText: 'What went well, what could improve…',
                    alignLabelWithHint: true,
                  ),
                ),
                const SizedBox(height: 4),
                SubmitButton(
                  label: existing == null ? 'Submit rating' : 'Update rating',
                  busy: _saving,
                  onPressed: _rating < 1 ? null : _submit,
                ),
              ],
            ),
    );
  }
}
