import '../core/api_client.dart';
import '../models/app_notification.dart';
import '../models/json.dart';
import '../models/paged.dart';

/// Notifications are scoped to the signed-in user by the token.
class NotificationService {
  NotificationService(this._api);
  final ApiClient _api;

  Future<List<AppNotification>> list({int pageSize = 100}) async {
    final data = await _api.get('/notifications', query: {'page': 1, 'page_size': pageSize});
    return Paged.fromJson(data, AppNotification.fromJson).items;
  }

  Future<int> unreadCount() async => toInt(asJson(await _api.get('/notifications/unread-count'))['unread']);

  Future<void> markRead(int id) async => _api.patch('/notifications/$id/read');

  Future<void> markAllRead() async => _api.post('/notifications/mark-all-read');
}
