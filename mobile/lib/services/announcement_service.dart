import '../core/api_client.dart';
import '../models/announcement.dart';
import '../models/json.dart';
import '../models/paged.dart';

/// News an administrator sends by hand. Disasters go through EmergencyService.
class AnnouncementService {
  AnnouncementService(this._api);
  final ApiClient _api;

  static const _base = '/announcements';

  Future<AnnouncementSetup> setup() async => AnnouncementSetup.fromJson(asJson(await _api.get('$_base/setup')));

  Future<Paged<Announcement>> list({int count = 5}) async =>
      Paged.fromJson(await _api.get(_base, query: {'page': 1, 'page_size': count}), Announcement.fromJson);

  Future<Announcement> send({
    required String title,
    required String message,
    required Audience audience,
    required bool byEmail,
  }) => _post('', body: {'title': title, 'message': message, 'audience': audience.name, 'by_email': byEmail});

  /// Takes it out of everybody's notifications. Emails that have left stay.
  Future<Announcement> withdraw(int id) => _post('/$id/withdraw');
  Future<Announcement> resumeEmails(int id) => _post('/$id/resume-emails');

  Future<Announcement> _post(String path, {Object? body}) async =>
      Announcement.fromJson(asJson(await _api.post('$_base$path', body: body)));
}
