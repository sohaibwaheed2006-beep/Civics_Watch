import '../models/report.dart';
import '../models/user.dart';

/// The backend's authoritative status transition matrix
/// (`app/services/report_workflow_service.py`). Offering only these keeps the
/// app from showing buttons the server will refuse with a 409.
const Map<ReportStatus, List<ReportStatus>> kAllowedTransitions = {
  ReportStatus.submitted: [ReportStatus.underReview, ReportStatus.rejected],
  ReportStatus.underReview: [ReportStatus.assigned, ReportStatus.inProgress, ReportStatus.rejected],
  ReportStatus.assigned: [ReportStatus.inProgress, ReportStatus.underReview],
  ReportStatus.inProgress: [ReportStatus.resolved, ReportStatus.assigned],
  ReportStatus.resolved: [ReportStatus.reopened],
  ReportStatus.rejected: [ReportStatus.underReview],
  ReportStatus.reopened: [ReportStatus.underReview, ReportStatus.assigned, ReportStatus.inProgress],
};

/// Admins may make any transition in the matrix.
List<ReportStatus> adminTransitions(ReportStatus current) => kAllowedTransitions[current] ?? const [];

/// Workers act only on their own assignment, and only forwards: start the
/// work, then resolve it. They may never reject.
List<ReportStatus> workerTransitions(User? user, Report report) {
  if (user == null || user.role != Role.worker || report.assignedWorkerId != user.id) {
    return const [];
  }
  switch (report.status) {
    case ReportStatus.assigned:
    case ReportStatus.reopened:
      return const [ReportStatus.inProgress];
    case ReportStatus.inProgress:
      return const [ReportStatus.resolved];
    default:
      return const [];
  }
}

bool isOwner(User? user, Report report) => user != null && report.citizenId != null && report.citizenId == user.id;

/// Citizens may delete their own report only while it is still `submitted`.
bool canWithdraw(User? user, Report report) =>
    user?.role == Role.citizen && isOwner(user, report) && report.status == ReportStatus.submitted;

/// The one transition a citizen may make: reopen their own resolved report.
bool canReopen(User? user, Report report) =>
    user?.role == Role.citizen && isOwner(user, report) && report.status == ReportStatus.resolved;

/// Voting on your own report is refused by the backend.
bool canUpvote(User? user, Report report) => user?.role == Role.citizen && !isOwner(user, report);

bool canRateWorker(User? user, Report report) =>
    isOwner(user, report) && report.status == ReportStatus.resolved && report.assignedWorkerId != null;
