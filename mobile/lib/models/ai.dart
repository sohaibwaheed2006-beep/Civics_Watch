import 'json.dart';
import 'report.dart';

/// `POST /ai/vision/analyze` result: what a photo shows.
class VisionAutoFill {
  const VisionAutoFill({
    required this.category,
    required this.priority,
    required this.title,
    required this.description,
    required this.confidence,
    required this.source,
    this.locationHint,
    this.spamScore = 0,
    this.isSpam = false,
    this.spamReason,
    this.issueDetected = true,
    this.retakeReason,
  });

  final ReportCategory category;
  final ReportPriority priority;
  final String title;
  final String description;
  final String? locationHint;
  final double confidence;
  final String source;
  final double spamScore;
  final bool isSpam;
  final String? spamReason;
  final bool issueDetected;
  final String? retakeReason;

  factory VisionAutoFill.fromJson(Json json) => VisionAutoFill(
    category: ReportCategory.parse(json['category']),
    priority: ReportPriority.parse(json['priority']),
    title: str(json['title']) ?? '',
    description: str(json['description']) ?? '',
    locationHint: str(json['location_hint']),
    confidence: toDouble(json['confidence']),
    source: str(json['source']) ?? 'unknown',
    spamScore: toDouble(json['spam_score']),
    isSpam: toBool(json['is_spam']),
    spamReason: str(json['spam_reason']),
    // Absent on older backends: only an explicit false blocks the citizen.
    issueDetected: toBool(json['issue_detected'], true),
    retakeReason: str(json['retake_reason']),
  );
}

/// Outcome of analysing a citizen photo. The report wizard only advances on
/// [PhotoDetected]; the other two keep the citizen on the photo step.
sealed class PhotoAnalysis {
  const PhotoAnalysis();
}

/// The photo shows a problem; [data] fills in the form.
class PhotoDetected extends PhotoAnalysis {
  const PhotoDetected(this.data);
  final VisionAutoFill data;
}

/// The photo is the problem (unreadable, too dark, not a public issue).
class PhotoRetake extends PhotoAnalysis {
  const PhotoRetake(this.reason);
  final String reason;
}

/// The photo service is the problem (outage, quota, network). Same photo can be
/// retried.
class PhotoUnavailable extends PhotoAnalysis {
  const PhotoUnavailable(this.reason);
  final String reason;
}

class WorkerSuggestion {
  const WorkerSuggestion({
    required this.workerId,
    required this.workerName,
    required this.openAssignments,
    required this.recentOnTimeRate,
    required this.score,
    this.departmentId,
  });

  final int workerId;
  final String workerName;
  final int? departmentId;
  final int openAssignments;
  final double recentOnTimeRate;
  final double score;

  factory WorkerSuggestion.fromJson(Json json) => WorkerSuggestion(
    workerId: toInt(json['worker_id']),
    workerName: str(json['worker_name']) ?? 'Worker',
    departmentId: intOrNull(json['department_id']),
    openAssignments: toInt(json['open_assignments']),
    recentOnTimeRate: toDouble(json['recent_on_time_rate']),
    score: toDouble(json['score']),
  );
}

/// `GET /ai/reports/{id}/auto-route`: the suggested department and worker.
class AutoRouteSuggestion {
  const AutoRouteSuggestion({this.departmentId, this.departmentName, this.worker});

  final int? departmentId;
  final String? departmentName;
  final WorkerSuggestion? worker;

  factory AutoRouteSuggestion.fromJson(Json json) => AutoRouteSuggestion(
    departmentId: intOrNull(json['department_id']),
    departmentName: str(json['department_name']),
    worker: json['suggested_worker'] is Map ? WorkerSuggestion.fromJson(asJson(json['suggested_worker'])) : null,
  );
}

class ClusterMember {
  const ClusterMember({required this.id, required this.title, required this.status});
  final int id;
  final String title;
  final ReportStatus status;
}

/// `GET /ai/reports/{id}/cluster`: reports grouped as the same incident.
class IncidentCluster {
  const IncidentCluster({required this.clusterId, required this.canonicalReportId, required this.members});

  final int? clusterId;
  final int canonicalReportId;
  final List<ClusterMember> members;

  factory IncidentCluster.fromJson(Json json) => IncidentCluster(
    clusterId: intOrNull(json['cluster_id']),
    canonicalReportId: toInt(json['canonical_report_id']),
    members: asList(json['members']).map((raw) {
      final m = asJson(raw);
      return ClusterMember(
        id: toInt(m['id']),
        title: str(m['title']) ?? 'Report',
        status: ReportStatus.parse(m['status']),
      );
    }).toList(),
  );
}
