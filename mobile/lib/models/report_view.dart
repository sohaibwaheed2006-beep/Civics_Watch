// The groups a list of reports can be narrowed to, such as "Past Deadline".

import 'report.dart';

const _openStatuses = [
  ReportStatus.submitted,
  ReportStatus.underReview,
  ReportStatus.assigned,
  ReportStatus.inProgress,
  ReportStatus.reopened,
];

/// What a report list can be narrowed to. The dashboards count the same
/// groups, so a number always opens the reports it counted; the website uses
/// the same ones. A reopened report waits for someone to act again, so it sits
/// with the waiting ones.
enum ReportView {
  unfinished('open', 'All Open', _openStatuses),
  waiting('waiting', 'Awaiting Review', [ReportStatus.submitted, ReportStatus.underReview, ReportStatus.reopened]),
  unassigned('unassigned', 'Needs a Worker', _openStatuses),
  working('working', 'With a Worker', [ReportStatus.assigned, ReportStatus.inProgress]),
  toStart('to_start', 'Awaiting Action', [ReportStatus.assigned, ReportStatus.reopened]),
  overdue('overdue', 'Past Deadline', _openStatuses),
  submitted('submitted', 'Submitted', [ReportStatus.submitted]),
  underReview('under_review', 'Under Review', [ReportStatus.underReview]),
  assigned('assigned', 'Assigned', [ReportStatus.assigned]),
  inProgress('in_progress', 'In Progress', [ReportStatus.inProgress]),
  reopened('reopened', 'Reopened', [ReportStatus.reopened]),
  resolved('resolved', 'Resolved', [ReportStatus.resolved]),
  rejected('rejected', 'Rejected', [ReportStatus.rejected]);

  const ReportView(this.value, this.label, this.statuses);

  /// The `view` in a list's address.
  final String value;
  final String label;
  final List<ReportStatus> statuses;

  bool matches(Report report) =>
      statuses.contains(report.status) &&
      (this != unassigned || report.assignedWorkerId == null) &&
      (this != overdue || report.isOverdue);

  static ReportView? parse(String? value) => ReportView.values.where((v) => v.value == value).firstOrNull;
}
