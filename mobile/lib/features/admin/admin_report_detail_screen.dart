// One report for an administrator: change its status, and give it to a worker
// (the server suggests one). Says so when the server found the same problem
// in another report.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../core/permissions.dart';
import '../../models/ai.dart';
import '../../models/department.dart';
import '../../models/report.dart';
import '../../models/user.dart';
import '../../services/services.dart';
import '../../ui/meta.dart';
import '../../ui/widgets/async_loader.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/origin_menu.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../common/note_sheet.dart';
import '../common/report_parts.dart';

class _AdminDetailData {
  const _AdminDetailData({required this.detail, required this.departments, this.suggestion});
  final ReportDetail detail;
  final List<Department> departments;
  final AutoRouteSuggestion? suggestion;
}

class AdminReportDetailScreen extends StatefulWidget {
  const AdminReportDetailScreen({super.key, required this.id});
  final int id;

  @override
  State<AdminReportDetailScreen> createState() => _AdminReportDetailScreenState();
}

class _AdminReportDetailScreenState extends State<AdminReportDetailScreen> {
  final _loader = GlobalKey<AsyncLoaderState<_AdminDetailData>>();
  bool _busy = false;

  Future<_AdminDetailData> _load() async {
    final s = context.read<Services>();
    final results = await Future.wait<Object?>([
      s.reports.detail(widget.id),
      s.departments.list().then<Object?>((v) => v, onError: (_) => const <Department>[]),
      s.ai.autoRoute(widget.id).then<Object?>((v) => v, onError: (_) => null),
    ]);
    return _AdminDetailData(
      detail: results[0] as ReportDetail,
      departments: results[1] as List<Department>,
      suggestion: results[2] as AutoRouteSuggestion?,
    );
  }

  Future<void> _run(Future<void> Function() action, String done) async {
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return;
      showSnack(context, done);
      await _loader.currentState?.reload();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _changeStatus(Report report, ReportStatus target) async {
    final reject = target == ReportStatus.rejected;
    final note = await askForNote(
      context,
      title: reject ? 'Reject this report?' : 'Change status to "${target.label}"?',
      message: reject
          ? 'For duplicates, and issues outside the city\'s jurisdiction. The citizen is told.'
          : target.description,
      label: reject ? 'Why? The citizen sees this (optional)' : 'Note (optional)',
      action: reject ? 'Hold to reject' : target.actionLabel,
      hold: reject,
    );
    if (note == null || !mounted) return;
    await _run(
      () => context.read<Services>().reports.updateStatus(report.id, target, note: note),
      'Status changed to ${target.label}.',
    );
  }

  Future<void> _assign(_AdminDetailData data, {int? workerId}) async {
    final report = data.detail.report;
    final suggested = data.suggestion;
    final result = await showModalBottomSheet<_Assignment>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _AssignSheet(
        departments: data.departments,
        initialDepartmentId: report.departmentId ?? suggested?.departmentId,
        initialWorkerId: workerId ?? report.assignedWorkerId ?? suggested?.worker?.workerId,
        initialPriority: report.priority,
        initialDeadline: report.deadlineAt,
      ),
    );
    if (result == null || !mounted) return;
    await _run(
      () => context.read<Services>().reports.assign(
        report.id,
        workerId: result.workerId,
        priority: result.priority,
        deadline: result.deadline,
        notes: result.notes,
      ),
      'Worker assigned and notified.',
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(leading: backTo(context, '/admin/reports'), title: Text('Report #${widget.id}')),
      body: AsyncLoader<_AdminDetailData>(
        key: _loader,
        load: _load,
        errorTitle: 'Could not load this report',
        builder: (context, data, reload) {
          final detail = data.detail;
          final report = detail.report;
          final worker = data.suggestion?.worker;
          final needsWorker = report.assignedWorkerId == null && report.status.isOpen;
          final duplicateOf = report.duplicateOfReportId;
          // "Assigned" without a worker means nothing; the assign button
          // covers it.
          final transitions = adminTransitions(report.status)
              .where((s) => s != ReportStatus.assigned || report.assignedWorkerId != null)
              .toList();

          return ReportPage(
            detail: detail,
            onRefresh: reload,
            showReporter: true,
            sections: [
              if (report.resolutionFlaggedForReview)
                InfoBanner(
                  kind: BannerKind.error,
                  title: 'Fix photo flagged for review',
                  message:
                      '${report.resolutionReviewReason ?? 'The last photo does not clearly show the repair.'} '
                      'Compare the photos, and reopen the report if it is not fixed.',
                ),
              if (duplicateOf != null)
                InfoBanner(
                  kind: BannerKind.info,
                  title: 'Possible duplicate',
                  message: 'It looks like report #$duplicateOf.',
                  actions: [
                    OutlinedButton(
                      onPressed: () => context.push('/admin/report/$duplicateOf'),
                      child: Text('Open report #$duplicateOf'),
                    ),
                  ],
                ),
              if (needsWorker && worker != null)
                _SuggestionCard(
                  worker: worker,
                  department: data.suggestion?.departmentName,
                  busy: _busy,
                  onAssign: () => _run(
                    () => context.read<Services>().reports.assign(
                      report.id,
                      workerId: worker.workerId,
                      priority: report.priority,
                    ),
                    'Dispatched to ${worker.workerName}.',
                  ),
                ),
              TimelineCard(detail: detail),
              PhotosCard(photos: detail.photos, category: report.category, title: 'Photo evidence'),
              ResponseCard(report: report, title: 'Assignment'),
              LocationCard(report: report),
            ],
            actions: [
              if (transitions.isNotEmpty)
                Builder(
                  builder: (anchor) => OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () async {
                            final target = await showOriginMenu<ReportStatus>(
                              anchor,
                              choices: [
                                for (final s in transitions)
                                  MenuChoice(s, s.actionLabel, danger: s == ReportStatus.rejected),
                              ],
                            );
                            if (target != null && mounted) await _changeStatus(report, target);
                          },
                    child: const Text('Change status'),
                  ),
                ),
              if (report.status.isOpen)
                SubmitButton(
                  label: report.assignedWorkerId == null ? 'Assign worker' : 'Reassign',
                  icon: Icons.assignment_ind_outlined,
                  busy: _busy,
                  onPressed: () => _assign(data),
                ),
            ],
          );
        },
      ),
    );
  }
}

/// A worker picked by department and workload, one tap to give the job to.
class _SuggestionCard extends StatelessWidget {
  const _SuggestionCard({required this.worker, required this.department, required this.busy, required this.onAssign});
  final WorkerSuggestion worker;
  final String? department;
  final bool busy;
  final VoidCallback onAssign;

  @override
  Widget build(BuildContext context) => SectionCard(
    title: 'Suggested assignment',
    icon: Icons.assignment_ind_outlined,
    borderColor: Theme.of(context).colorScheme.primary.withValues(alpha: 0.35),
    subtitle: 'Picked by department and how much work each worker has.',
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        InfoRow(
          leading: UserAvatar(name: worker.workerName, role: Role.worker),
          label: department ?? 'Field worker',
          value: worker.workerName,
        ),
        Text(
          '${plural(worker.openAssignments, 'open order')} · '
          '${formatPercent(worker.recentOnTimeRate)} finished on time',
          style: Theme.of(context).textTheme.bodySmall?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant),
        ),
        const SizedBox(height: 14),
        FilledButton.tonal(
          onPressed: busy ? null : onAssign,
          child: Text('Dispatch to ${worker.workerName}', textAlign: TextAlign.center),
        ),
      ],
    ),
  );
}

class _Assignment {
  const _Assignment({required this.workerId, required this.priority, this.deadline, this.notes});
  final int workerId;
  final ReportPriority priority;
  final DateTime? deadline;
  final String? notes;
}

class _AssignSheet extends StatefulWidget {
  const _AssignSheet({
    required this.departments,
    required this.initialPriority,
    this.initialDepartmentId,
    this.initialWorkerId,
    this.initialDeadline,
  });

  final List<Department> departments;
  final int? initialDepartmentId;
  final int? initialWorkerId;
  final ReportPriority initialPriority;
  final DateTime? initialDeadline;

  @override
  State<_AssignSheet> createState() => _AssignSheetState();
}

class _AssignSheetState extends State<_AssignSheet> {
  late int? _departmentId = widget.initialDepartmentId;
  late int? _workerId = widget.initialWorkerId;
  late ReportPriority _priority = widget.initialPriority;
  late DateTime? _deadline = widget.initialDeadline;
  final _notes = TextEditingController();
  List<User>? _workers;
  bool _loadingWorkers = false;

  @override
  void initState() {
    super.initState();
    _loadWorkers();
  }

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  Future<void> _loadWorkers() async {
    final department = _departmentId;
    setState(() => _loadingWorkers = true);
    try {
      final workers = await context.read<Services>().users.workers(departmentId: department);
      if (!mounted || department != _departmentId) return;
      setState(() {
        _workers = workers;
        if (_workerId != null && !workers.any((w) => w.id == _workerId)) _workerId = null;
      });
    } catch (e) {
      if (mounted) {
        setState(() => _workers = const []);
        showError(context, e);
      }
    } finally {
      if (mounted) setState(() => _loadingWorkers = false);
    }
  }

  Future<void> _pickDeadline() async {
    final now = DateTime.now();
    final current = _deadline;
    final date = await showDatePicker(
      context: context,
      // An overdue deadline lies before `firstDate`, which the picker rejects.
      initialDate: current != null && current.isAfter(now) ? current : now.add(const Duration(days: 2)),
      firstDate: now,
      lastDate: now.add(const Duration(days: 365)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(_deadline ?? now.add(const Duration(hours: 1))),
    );
    if (!mounted) return;
    final t = time ?? const TimeOfDay(hour: 17, minute: 0);
    setState(() => _deadline = DateTime(date.year, date.month, date.day, t.hour, t.minute));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final workers = _workers ?? const <User>[];
    final departmentIds = widget.departments.map((d) => d.id).toSet();
    return SheetBody(
      title: 'Dispatch field worker',
      message: "The report's department follows the worker you choose.",
      children: [
        DropdownButtonFormField<int?>(
          initialValue: departmentIds.contains(_departmentId) ? _departmentId : null,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Department (filters workers)'),
          items: [
            const DropdownMenuItem<int?>(value: null, child: Text('All departments')),
            for (final d in widget.departments)
              DropdownMenuItem<int?>(
                value: d.id,
                child: Text(d.name, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: (v) {
            setState(() => _departmentId = v);
            _loadWorkers();
          },
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          key: ValueKey('workers-$_departmentId-${workers.length}'),
          initialValue: workers.any((w) => w.id == _workerId) ? _workerId : null,
          isExpanded: true,
          decoration: InputDecoration(
            labelText: 'Field worker',
            helperText: _loadingWorkers
                ? 'Loading workers…'
                : (workers.isEmpty ? 'No active workers in this department.' : null),
          ),
          items: [
            for (final w in workers)
              DropdownMenuItem<int>(
                value: w.id,
                child: Text(w.fullName, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: (v) => setState(() => _workerId = v),
        ),
        const SizedBox(height: 18),
        Text('Priority', style: theme.textTheme.labelLarge),
        const SizedBox(height: 8),
        PillTabs<ReportPriority>(
          tabs: [for (final p in ReportPriority.values) PillTab(p, p.label)],
          selected: (p) => p == _priority,
          onChanged: (p) => setState(() => _priority = p),
        ),
        const SizedBox(height: 18),
        Text('Target deadline', style: theme.textTheme.labelLarge),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _pickDeadline,
                icon: const Icon(Icons.event_outlined, size: 18),
                label: Text(_deadline == null ? "The department's usual time" : formatDateTime(_deadline)),
              ),
            ),
            if (_deadline != null) ...[
              const SizedBox(width: 6),
              IconButton(
                tooltip: 'Clear deadline',
                onPressed: () => setState(() => _deadline = null),
                icon: const Icon(Icons.close),
              ),
            ],
          ],
        ),
        const SizedBox(height: 18),
        TextField(
          controller: _notes,
          maxLength: 1000,
          minLines: 2,
          maxLines: 4,
          textCapitalization: TextCapitalization.sentences,
          decoration: const InputDecoration(
            labelText: 'Instructions for the worker (optional)',
            alignLabelWithHint: true,
            counterText: '',
          ),
        ),
        const SizedBox(height: 16),
        SubmitButton(
          label: 'Confirm assignment',
          onPressed: _workerId == null
              ? null
              : () => Navigator.pop(
                  context,
                  _Assignment(workerId: _workerId!, priority: _priority, deadline: _deadline, notes: _notes.text),
                ),
        ),
      ],
    );
  }
}
