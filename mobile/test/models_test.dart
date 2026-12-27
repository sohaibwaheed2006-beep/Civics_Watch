// Reading the server's data, also when a part is missing or looks different.

import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:neighborhood_reporter/models/ai.dart';
import 'package:neighborhood_reporter/models/analytics.dart';
import 'package:neighborhood_reporter/models/app_notification.dart';
import 'package:neighborhood_reporter/models/json.dart';
import 'package:neighborhood_reporter/models/paged.dart';
import 'package:neighborhood_reporter/models/picked_photo.dart';
import 'package:neighborhood_reporter/models/report.dart';
import 'package:neighborhood_reporter/models/report_view.dart';
import 'package:neighborhood_reporter/models/user.dart';

import 'helpers.dart';

void main() {
  group('Report.fromJson', () {
    test('reads the backend ReportRead shape', () {
      final r = Report.fromJson(backendReport());
      expect(r.id, 7);
      expect(r.category, ReportCategory.garbage);
      expect(r.status, ReportStatus.assigned);
      expect(r.priority, ReportPriority.high);
      expect(r.locationText, '12 Elm St');
      expect(r.assignedWorkerId, 4);
      expect(r.createdAt.toUtc(), DateTime.utc(2026, 11, 1, 10));
      expect(r.updatedAt.toUtc(), DateTime.utc(2026, 11, 2, 10));
      expect(r.aiConfidence, 0.91);
    });

    test('accepts the web alias garbage_waste and unknown values', () {
      expect(ReportCategory.parse('garbage_waste'), ReportCategory.garbage);
      expect(ReportCategory.parse('nonsense'), ReportCategory.other);
      expect(ReportStatus.parse(null), ReportStatus.submitted);
    });

    test('map markers (no description, no citizen) still parse', () {
      final r = Report.fromJson({
        'id': 1,
        'title': 'Pothole',
        'category': 'road_damage',
        'status': 'submitted',
        'priority': 'urgent',
        'latitude': '40.5',
        'longitude': -73.9,
        'created_at': '2026-11-01T10:00:00',
      });
      expect(r.latitude, 40.5);
      expect(r.description, '');
      expect(r.citizenId, isNull);
      // Naive timestamps are UTC.
      expect(r.createdAt.toUtc(), DateTime.utc(2026, 11, 1, 10));
      expect(r.place, '40.50000, -73.90000');
    });

    test('isOverdue only for open reports past their deadline', () {
      final past = DateTime.now().subtract(const Duration(hours: 2)).toUtc().toIso8601String();
      expect(Report.fromJson(backendReport(deadline: past)).isOverdue, isTrue);
      expect(Report.fromJson(backendReport(deadline: past, status: 'resolved')).isOverdue, isFalse);
      expect(Report.fromJson(backendReport()).isOverdue, isFalse);
    });
  });

  test('Paged.fromJson reads {items, meta}', () {
    final page = Paged.fromJson({
      'items': [backendReport(id: 1), backendReport(id: 2)],
      'meta': {'page': 1, 'page_size': 2, 'total_items': 5, 'total_pages': 3},
    }, Report.fromJson);
    expect(page.items.map((r) => r.id), [1, 2]);
    expect(page.totalItems, 5);
    expect(page.hasNext, isTrue);
  });

  test('User round-trips through the cached JSON', () {
    final user = User.fromJson({
      'id': 3,
      'full_name': 'Adam Admin',
      'email': 'admin@example.com',
      'role': 'admin',
      'is_active': true,
      'is_verified': true,
      'department_id': null,
      'created_at': '2026-10-10T12:00:00Z',
      'updated_at': '2026-10-10T12:00:00Z',
    });
    final copy = User.decode(user.encode())!;
    expect(copy.role, Role.admin);
    expect(copy.fullName, 'Adam Admin');
    expect(User.decode('not json'), isNull);
  });

  test('notifications read notification_type', () {
    final n = AppNotification.fromJson({
      'id': 9,
      'user_id': 2,
      'report_id': 7,
      'notification_type': 'resolved',
      'title': 'Your report has been resolved',
      'message': 'Report #7 moved from in_progress to resolved.',
      'is_read': false,
      'created_at': '2026-11-03T08:00:00Z',
    });
    expect(n.type, 'resolved');
    expect(n.reportId, 7);
    expect(n.copyWith(isRead: true).isRead, isTrue);
  });

  test('VisionAutoFill: missing issue_detected means detected', () {
    final v = VisionAutoFill.fromJson({
      'category': 'garbage',
      'priority': 'medium',
      'title': 't',
      'description': 'd',
      'confidence': 0.8,
      'source': 'gemini',
    });
    expect(v.issueDetected, isTrue);
    expect(v.category, ReportCategory.garbage);
    expect(VisionAutoFill.fromJson({'issue_detected': false}).issueDetected, isFalse);
  });

  test('days without reports come back as zeros', () {
    final days = fillDays(
      [DayCount(DateTime.utc(2026, 3, 2), 4, 1), DayCount(DateTime.utc(2026, 3, 5), 2)],
      from: DateTime.utc(2026, 3, 1),
      to: DateTime.utc(2026, 3, 6),
    );
    expect(days.map((d) => d.sentIn), [0, 4, 0, 0, 2, 0]);
    expect(days[1].fixed, 1);
    expect(fillDays(const []), isEmpty);
  });

  test('assigned and started reports are both with a worker', () {
    const summary = AnalyticsSummary(
      totalReports: 10,
      openReports: 4,
      resolvedReports: 5,
      rejectedReports: 1,
      overdueReports: 2,
      reportsLast7Days: 3,
      byStatus: [StatusCount(ReportStatus.assigned, 2), StatusCount(ReportStatus.inProgress, 1)],
      byCategory: [],
      overTime: [],
      departments: [],
    );
    expect(summary.count(ReportView.working), 3);
    expect(summary.count(ReportView.toStart), 2);
  });

  test('photo type is sniffed from bytes, like the backend does', () {
    expect(PickedPhoto.sniffMimeType(Uint8List.fromList([0xFF, 0xD8, 0xFF, 0xE0])), 'image/jpeg');
    expect(
      PickedPhoto.sniffMimeType(Uint8List.fromList([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])),
      'image/png',
    );
    expect(PickedPhoto.sniffMimeType(Uint8List.fromList('RIFF\x00\x00\x00\x00WEBP'.codeUnits)), 'image/webp');
    // HEIC ("....ftypheic") is not accepted by the backend.
    expect(PickedPhoto.sniffMimeType(Uint8List.fromList('\x00\x00\x00\x18ftypheic'.codeUnits)), isNull);
  });

  test('dateOrNull treats offset-less timestamps as UTC', () {
    expect(dateOrNull('2026-01-01T00:00:00')!.toUtc(), DateTime.utc(2026));
    expect(dateOrNull(''), isNull);
    expect(dateOrNull(5), isNull);
  });
}
