import 'package:material_ui/material_ui.dart';

import '../models/report.dart';
import '../models/user.dart';
import 'theme.dart';

/// Colours, icons and photos for the domain enums, kept out of the models so
/// they stay UI-free.
extension ReportStatusUi on ReportStatus {
  Color get color => switch (this) {
    ReportStatus.submitted => AppColors.slate,
    ReportStatus.underReview => AppColors.amber,
    ReportStatus.assigned => AppColors.blue,
    ReportStatus.inProgress => AppColors.teal,
    ReportStatus.resolved => AppColors.emerald,
    ReportStatus.rejected => AppColors.rose,
    ReportStatus.reopened => AppColors.purple,
  };

  IconData get icon => switch (this) {
    ReportStatus.submitted => Icons.schedule,
    ReportStatus.underReview => Icons.fact_check_outlined,
    ReportStatus.assigned => Icons.assignment_ind_outlined,
    ReportStatus.inProgress => Icons.construction,
    ReportStatus.resolved => Icons.check_circle_outline,
    ReportStatus.rejected => Icons.cancel_outlined,
    ReportStatus.reopened => Icons.replay,
  };

  /// Verb for a button that moves a report to this status.
  String get actionLabel => switch (this) {
    ReportStatus.submitted => 'Mark submitted',
    ReportStatus.underReview => 'Send to review',
    ReportStatus.assigned => 'Mark assigned',
    ReportStatus.inProgress => 'Start work',
    ReportStatus.resolved => 'Mark resolved',
    ReportStatus.rejected => 'Reject',
    ReportStatus.reopened => 'Reopen',
  };
}

extension ReportPriorityUi on ReportPriority {
  Color get color => switch (this) {
    ReportPriority.low => AppColors.slate,
    ReportPriority.medium => AppColors.blue,
    ReportPriority.high => AppColors.amber,
    ReportPriority.urgent => AppColors.red,
  };
}

extension ReportCategoryUi on ReportCategory {
  Color get color => switch (this) {
    ReportCategory.roadDamage => AppColors.amber,
    ReportCategory.streetlight => AppColors.yellow,
    ReportCategory.garbage => AppColors.rose,
    ReportCategory.waterLeak => AppColors.sky,
    ReportCategory.drainage => AppColors.indigo,
    ReportCategory.publicProperty => AppColors.purple,
    ReportCategory.other => AppColors.slate,
  };

  IconData get icon => switch (this) {
    ReportCategory.roadDamage => Icons.add_road,
    ReportCategory.streetlight => Icons.lightbulb_outline,
    ReportCategory.garbage => Icons.delete_outline,
    ReportCategory.waterLeak => Icons.water_drop_outlined,
    ReportCategory.drainage => Icons.waves,
    ReportCategory.publicProperty => Icons.park_outlined,
    ReportCategory.other => Icons.help_outline,
  };

  /// A photo of this kind of problem. The website uses the same ones.
  String get photo => switch (this) {
    ReportCategory.garbage => 'assets/photos/categories/garbage_waste.webp',
    _ => 'assets/photos/categories/$value.webp',
  };
}

/// A photo for a department, picked by its name. Null when none fits.
String? departmentPhoto(String name) {
  final n = name.toLowerCase();
  if (RegExp('electric|light|power').hasMatch(n)) return 'assets/photos/departments/electrical.webp';
  if (RegExp('plumb|water|drain|sewer').hasMatch(n)) return 'assets/photos/departments/plumbing.webp';
  if (RegExp('general|road|works|street').hasMatch(n)) return 'assets/photos/departments/general_works.webp';
  return null;
}

extension RoleUi on Role {
  Color get color => switch (this) {
    Role.citizen => AppColors.teal,
    Role.admin => AppColors.indigo,
    Role.worker => AppColors.amber,
  };

  IconData get icon => switch (this) {
    Role.citizen => Icons.person_outline,
    Role.admin => Icons.admin_panel_settings_outlined,
    Role.worker => Icons.engineering_outlined,
  };

  /// Where each role lands after signing in.
  String get homePath => switch (this) {
    Role.citizen => '/citizen/home',
    Role.admin => '/admin/home',
    Role.worker => '/worker/home',
  };

  String get pathPrefix => switch (this) {
    Role.citizen => '/citizen',
    Role.admin => '/admin',
    Role.worker => '/worker',
  };

  /// The full-screen detail route this role uses for a report.
  String reportPath(int id) => switch (this) {
    Role.citizen => '/citizen/report/$id',
    Role.admin => '/admin/report/$id',
    Role.worker => '/worker/order/$id',
  };
}

/// Map marker colour, matching the web map: status first, urgent stands out.
Color markerColor(Report r) {
  if (r.status == ReportStatus.resolved) return AppColors.emerald;
  if (r.status == ReportStatus.inProgress) return AppColors.blue;
  if (r.status == ReportStatus.rejected) return AppColors.slate;
  if (r.priority == ReportPriority.urgent) return AppColors.rose;
  if (r.status == ReportStatus.underReview) return AppColors.amber;
  return AppColors.teal;
}
