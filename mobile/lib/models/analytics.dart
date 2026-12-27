// The numbers for the administrator's home and analytics pages.

import 'report.dart';
import 'report_view.dart';

class StatusCount {
  const StatusCount(this.status, this.count);
  final ReportStatus status;
  final int count;
}

class CategoryCount {
  const CategoryCount(this.category, this.count);
  final ReportCategory category;
  final int count;
}

/// Reports sent in and fixed on one calendar day (UTC).
class DayCount {
  const DayCount(this.day, this.sentIn, [this.fixed = 0]);
  final DateTime day;
  final int sentIn;
  final int fixed;
}

class DepartmentMetric {
  const DepartmentMetric({
    required this.departmentId,
    required this.departmentName,
    required this.totalReports,
    required this.resolvedReports,
    required this.overdueReports,
    this.averageResolutionHours,
    this.onTimeRate,
  });

  final int departmentId;
  final String departmentName;
  final int totalReports;
  final int resolvedReports;
  final int overdueReports;
  final double? averageResolutionHours;

  /// Share (0-1) of finished reports with a deadline that met it. Null when
  /// nothing with a deadline has been finished.
  final double? onTimeRate;
}

/// The admin overview and numbers page, composed from the five
/// `/analytics/*` endpoints.
class AnalyticsSummary {
  const AnalyticsSummary({
    required this.totalReports,
    required this.openReports,
    required this.resolvedReports,
    required this.rejectedReports,
    required this.overdueReports,
    required this.reportsLast7Days,
    required this.byStatus,
    required this.byCategory,
    required this.overTime,
    required this.departments,
    this.averageResolutionHours,
    this.onTimeRate,
  });

  final int totalReports;
  final int openReports;
  final int resolvedReports;
  final int rejectedReports;
  final int overdueReports;
  final int reportsLast7Days;
  final double? averageResolutionHours;

  /// Share (0-1) of finished reports with a deadline that met it.
  final double? onTimeRate;
  final List<StatusCount> byStatus;
  final List<CategoryCount> byCategory;
  final List<DayCount> overTime;
  final List<DepartmentMetric> departments;

  /// How many reports are in one of the [view]'s statuses.
  int count(ReportView view) =>
      byStatus.where((s) => view.statuses.contains(s.status)).fold(0, (sum, s) => sum + s.count);
}

/// The API leaves out days on which nothing happened. Put them back as zeros,
/// so a line chart does not draw a slope across a quiet week.
List<DayCount> fillDays(List<DayCount> points, {DateTime? from, DateTime? to}) {
  DateTime day(DateTime d) => DateTime.utc(d.year, d.month, d.day);
  final start = from ?? points.firstOrNull?.day;
  if (start == null) return const [];
  final byDay = {for (final p in points) day(p.day): p};
  var last = day(to ?? DateTime.now().toUtc());
  if (points.isNotEmpty && day(points.last.day).isAfter(last)) last = day(points.last.day);
  return [for (var d = day(start); !d.isAfter(last); d = d.add(const Duration(days: 1))) byDay[d] ?? DayCount(d, 0)];
}
