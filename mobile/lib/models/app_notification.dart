// One message to the signed-in person.

import 'json.dart';

class AppNotification {
  const AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.message,
    required this.isRead,
    required this.createdAt,
    this.reportId,
  });

  final int id;

  /// Backend `NotificationType`: report_submitted, status_changed, assignment,
  /// reassignment, resolved, rejected, reopened, deadline_warning, overdue,
  /// emergency_alert, sos, announcement.
  final String type;
  final String title;
  final String message;
  final bool isRead;
  final int? reportId;
  final DateTime createdAt;

  /// Belongs to the emergency section, not to a report.
  bool get isEmergency => type == 'emergency_alert' || type == 'sos';

  /// News an administrator wrote.
  bool get isAnnouncement => type == 'announcement';

  AppNotification copyWith({bool? isRead}) => AppNotification(
    id: id,
    type: type,
    title: title,
    message: message,
    isRead: isRead ?? this.isRead,
    createdAt: createdAt,
    reportId: reportId,
  );

  factory AppNotification.fromJson(Json json) => AppNotification(
    id: toInt(json['id']),
    type: str(json['notification_type'] ?? json['type']) ?? 'status_changed',
    title: str(json['title']) ?? 'Notification',
    message: str(json['message']) ?? '',
    isRead: toBool(json['is_read']),
    reportId: intOrNull(json['report_id']),
    createdAt: toDate(json['created_at']),
  );
}
