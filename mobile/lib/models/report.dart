import 'json.dart';

enum ReportStatus {
  submitted('submitted', 'Submitted', 'Report created and queued for review.'),
  underReview('under_review', 'Under Review', 'Being assessed by the administration.'),
  assigned('assigned', 'Assigned', 'Dispatched to a department and field worker.'),
  inProgress('in_progress', 'In Progress', 'Field workers are actively fixing the problem.'),
  resolved('resolved', 'Resolved', 'Issue inspected and fixed.'),
  rejected('rejected', 'Rejected', 'Duplicate, non-civic, or outside jurisdiction.'),
  reopened('reopened', 'Reopened', 'Reopened because the issue came back or the fix was not enough.');

  const ReportStatus(this.value, this.label, this.description);
  final String value;
  final String label;
  final String description;

  bool get isOpen => this != resolved && this != rejected;

  static ReportStatus parse(Object? value) =>
      ReportStatus.values.firstWhere((s) => s.value == value, orElse: () => ReportStatus.submitted);
}

enum ReportPriority {
  low('low', 'Low'),
  medium('medium', 'Medium'),
  high('high', 'High'),
  urgent('urgent', 'Urgent');

  const ReportPriority(this.value, this.label);
  final String value;
  final String label;

  static ReportPriority parse(Object? value) =>
      ReportPriority.values.firstWhere((p) => p.value == value, orElse: () => ReportPriority.medium);
}

/// Values match the backend enum exactly (`garbage`, not the web app's
/// `garbage_waste` alias).
enum ReportCategory {
  roadDamage(
    'road_damage',
    'Road Damage / Pothole',
    'Roads & Potholes',
    'Potholes, cracked asphalt, missing manhole covers, unsafe road surfaces.',
  ),
  streetlight(
    'streetlight',
    'Streetlight Outage',
    'Lighting & Power',
    'Broken, flickering, or non-functioning streetlights and public lighting.',
  ),
  garbage(
    'garbage',
    'Garbage & Waste',
    'Waste & Sanitation',
    'Illegal dumping, uncollected municipal waste, overflowing public bins.',
  ),
  waterLeak(
    'water_leak',
    'Water Main Leak',
    'Water Main Leaks',
    'Burst pipes, pooling clean water, municipal main leaks.',
  ),
  drainage(
    'drainage',
    'Blocked Drainage',
    'Blocked Drainage',
    'Clogged storm drains, flooded culverts, stormwater backup.',
  ),
  publicProperty(
    'public_property',
    'Damaged Public Property',
    'Parks & Property',
    'Vandalism, broken benches, damaged bus shelters, playground issues.',
  ),
  other('other', 'Other Issue', 'Other', 'Other civic hazards: overgrown trees, obstructed sidewalks, and more.');

  const ReportCategory(this.value, this.label, this.shortLabel, this.description);
  final String value;
  final String label;
  final String shortLabel;
  final String description;

  static ReportCategory parse(Object? value) {
    // Accept the web app's alias too, in case it ever reaches us.
    final v = value == 'garbage_waste' ? 'garbage' : value;
    return ReportCategory.values.firstWhere((c) => c.value == v, orElse: () => ReportCategory.other);
  }
}

/// A report as returned by the list (`ReportSummary`), detail (`ReportRead`)
/// and map (`ReportMapMarker`) endpoints. Fields a given endpoint does not
/// send are null.
class Report {
  const Report({
    required this.id,
    required this.title,
    required this.description,
    required this.category,
    required this.priority,
    required this.status,
    required this.latitude,
    required this.longitude,
    required this.createdAt,
    required this.updatedAt,
    this.citizenId,
    this.citizenName,
    this.citizenEmail,
    this.departmentId,
    this.departmentName,
    this.assignedWorkerId,
    this.assignedWorkerName,
    this.deadlineAt,
    this.resolvedAt,
    this.voteCount = 0,
    this.coverPhotoUrl,
    this.photoCount = 0,
    this.locationText,
    this.aiCategory,
    this.aiConfidence,
    this.aiPrioritySuggested,
    this.duplicateScore,
    this.duplicateOfReportId,
    this.incidentClusterId,
    this.resolutionPhotoMatchScore,
    this.resolutionFlaggedForReview = false,
    this.resolutionReviewReason,
    this.spamScore,
    this.spamFlagged = false,
    this.spamReason,
  });

  final int id;
  final String title;
  final String description;
  final ReportCategory category;
  final ReportPriority priority;
  final ReportStatus status;
  final double latitude;
  final double longitude;
  final DateTime createdAt;
  final DateTime updatedAt;
  final int? citizenId;
  final String? citizenName;
  final String? citizenEmail;
  final int? departmentId;
  final String? departmentName;
  final int? assignedWorkerId;
  final String? assignedWorkerName;
  final DateTime? deadlineAt;
  final DateTime? resolvedAt;
  final int voteCount;

  /// The first photo, for lists. Resolve with `ApiClient.resolveUrl`.
  final String? coverPhotoUrl;
  final int photoCount;
  final String? locationText;
  final String? aiCategory;
  final double? aiConfidence;
  final String? aiPrioritySuggested;
  final double? duplicateScore;
  final int? duplicateOfReportId;
  final int? incidentClusterId;
  final double? resolutionPhotoMatchScore;
  final bool resolutionFlaggedForReview;
  final String? resolutionReviewReason;
  final double? spamScore;
  final bool spamFlagged;
  final String? spamReason;

  bool get isOverdue => deadlineAt != null && deadlineAt!.isBefore(DateTime.now()) && status.isOpen;

  String get coordinates => '${latitude.toStringAsFixed(5)}, ${longitude.toStringAsFixed(5)}';

  /// The address, or the coordinates when none was given.
  String get place => locationText ?? coordinates;

  factory Report.fromJson(Json json) {
    final created = toDate(json['created_at']);
    return Report(
      id: toInt(json['id']),
      title: str(json['title']) ?? 'Untitled report',
      description: str(json['description']) ?? '',
      category: ReportCategory.parse(json['category']),
      priority: ReportPriority.parse(json['priority']),
      status: ReportStatus.parse(json['status']),
      latitude: toDouble(json['latitude']),
      longitude: toDouble(json['longitude']),
      createdAt: created,
      updatedAt: dateOrNull(json['updated_at']) ?? created,
      citizenId: intOrNull(json['citizen_id']),
      citizenName: str(json['citizen_name']),
      citizenEmail: str(json['citizen_email']),
      departmentId: intOrNull(json['department_id']),
      departmentName: str(json['department_name']),
      assignedWorkerId: intOrNull(json['assigned_worker_id']),
      assignedWorkerName: str(json['assigned_worker_name']),
      deadlineAt: dateOrNull(json['deadline_at'] ?? json['deadline']),
      resolvedAt: dateOrNull(json['resolved_at']),
      voteCount: toInt(json['vote_count']),
      coverPhotoUrl: str(json['cover_photo_url']),
      photoCount: toInt(json['photo_count']),
      locationText: str(json['location_text']),
      aiCategory: str(json['ai_category']),
      aiConfidence: doubleOrNull(json['ai_confidence']),
      aiPrioritySuggested: str(json['ai_priority_suggested']),
      duplicateScore: doubleOrNull(json['duplicate_score']),
      duplicateOfReportId: intOrNull(json['duplicate_of_report_id']),
      incidentClusterId: intOrNull(json['incident_cluster_id']),
      resolutionPhotoMatchScore: doubleOrNull(json['resolution_photo_match_score']),
      resolutionFlaggedForReview: toBool(json['resolution_flagged_for_review']),
      resolutionReviewReason: str(json['resolution_review_reason']),
      spamScore: doubleOrNull(json['spam_score']),
      spamFlagged: toBool(json['spam_flagged']),
      spamReason: str(json['spam_reason']),
    );
  }
}

class ReportPhoto {
  const ReportPhoto({
    required this.id,
    required this.url,
    required this.filename,
    required this.contentType,
    required this.fileSize,
    required this.createdAt,
  });

  final int id;

  /// As sent by the server: absolute (object storage) or relative (local
  /// disk). Resolve with `ApiClient.resolveUrl` before loading.
  final String url;
  final String filename;
  final String contentType;
  final int fileSize;
  final DateTime createdAt;

  factory ReportPhoto.fromJson(Json json) => ReportPhoto(
    id: toInt(json['id']),
    url: str(json['url']) ?? '',
    filename: str(json['original_filename']) ?? 'photo',
    contentType: str(json['content_type']) ?? 'image/jpeg',
    fileSize: toInt(json['file_size']),
    createdAt: toDate(json['created_at']),
  );
}

class StatusHistoryEntry {
  const StatusHistoryEntry({
    required this.id,
    required this.newStatus,
    required this.changedById,
    required this.createdAt,
    this.oldStatus,
    this.note,
  });

  final int id;
  final ReportStatus? oldStatus;
  final ReportStatus newStatus;
  final int changedById;
  final String? note;
  final DateTime createdAt;

  factory StatusHistoryEntry.fromJson(Json json) => StatusHistoryEntry(
    id: toInt(json['id']),
    oldStatus: json['old_status'] == null ? null : ReportStatus.parse(json['old_status']),
    newStatus: ReportStatus.parse(json['new_status']),
    changedById: toInt(json['changed_by_id']),
    note: str(json['note']),
    createdAt: toDate(json['created_at']),
  );
}

class VoteState {
  const VoteState({required this.count, required this.voted});
  final int count;
  final bool voted;

  factory VoteState.fromJson(Json json) => VoteState(count: toInt(json['count']), voted: toBool(json['voted']));
}

/// Everything the detail screens show about one report.
class ReportDetail {
  const ReportDetail({required this.report, this.photos = const [], this.history = const [], this.votes});

  final Report report;
  final List<ReportPhoto> photos;
  final List<StatusHistoryEntry> history;
  final VoteState? votes;
}
