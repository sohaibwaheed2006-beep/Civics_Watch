import '../core/api_client.dart';
import 'ai_service.dart';
import 'analytics_service.dart';
import 'announcement_service.dart';
import 'auth_service.dart';
import 'bonus_service.dart';
import 'department_service.dart';
import 'emergency_service.dart';
import 'geocoding_service.dart';
import 'notification_service.dart';
import 'report_service.dart';
import 'user_service.dart';

/// Every backend service, built once over the shared [ApiClient] and handed
/// to the widget tree through Provider.
class Services {
  Services(this.api, {GeocodingService? geocoding})
    : auth = AuthService(api),
      reports = ReportService(api),
      users = UserService(api),
      departments = DepartmentService(api),
      emergency = EmergencyService(api),
      announcements = AnnouncementService(api),
      notifications = NotificationService(api),
      analytics = AnalyticsService(api),
      ai = AiService(api),
      bonus = BonusService(api),
      reviews = ReviewService(api),
      geocoding = geocoding ?? GeocodingService();

  final ApiClient api;
  final AuthService auth;
  final ReportService reports;
  final UserService users;
  final DepartmentService departments;
  final EmergencyService emergency;
  final AnnouncementService announcements;
  final NotificationService notifications;
  final AnalyticsService analytics;
  final AiService ai;
  final BonusService bonus;
  final ReviewService reviews;
  final GeocodingService geocoding;
}
