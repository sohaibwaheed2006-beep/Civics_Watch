import '../core/api_client.dart';
import '../models/emergency.dart';
import '../models/json.dart';
import '../models/paged.dart';

/// Disaster alerts, hospitals and calls for help.
///
/// Nothing here falls back on old or example data: a call for help that only
/// seems to have been sent would be worse than an error.
class EmergencyService {
  EmergencyService(this._api);
  final ApiClient _api;

  static const _base = '/emergency';

  Future<EmergencyNow> now() async => EmergencyNow.fromJson(asJson(await _api.get('$_base/now')));

  // --- Alerts ----------------------------------------------------------------

  Future<Paged<EmergencyAlert>> alerts({int count = 5}) async =>
      Paged.fromJson(await _api.get('$_base/alerts', query: _first(count)), EmergencyAlert.fromJson);

  Future<Paged<AdminAlert>> adminAlerts({int count = 5}) async =>
      Paged.fromJson(await _api.get('$_base/admin/alerts', query: _first(count)), AdminAlert.fromJson);

  Future<void> startAlert({required EmergencyKind kind, required String area, String? message, required int hours}) =>
      _api.post('$_base/alerts', body: {'kind': kind.name, 'area': area, 'message': ?message, 'hours': hours});

  Future<void> editAlert(int id, {String? message, int? hours}) =>
      _api.patch('$_base/alerts/$id', body: {'message': ?message, 'hours': ?hours});

  Future<void> sendAlert(int id) => _api.post('$_base/alerts/$id/send');
  Future<void> endAlert(int id) => _api.post('$_base/alerts/$id/end');
  Future<void> resumeEmails(int id) => _api.post('$_base/alerts/$id/resume-emails');
  Future<void> practice(EmergencyKind kind) => _api.post('$_base/practice', body: {'kind': kind.name});

  // --- How it is set up --------------------------------------------------------

  Future<EmergencyStatus> status() async => EmergencyStatus.fromJson(asJson(await _api.get('$_base/status')));

  Future<EmergencyStatus> setAutoAlerts(bool on) async =>
      EmergencyStatus.fromJson(asJson(await _api.patch('$_base/status', body: {'auto_alerts': on})));

  // --- Hospitals ---------------------------------------------------------------

  /// Nearest first.
  Future<List<NearHospital>> nearbyHospitals(double latitude, double longitude) async {
    final data = await _api.get(
      '$_base/hospitals/nearby',
      query: {'latitude': latitude, 'longitude': longitude, 'limit': 12},
    );
    return asList(data).map((h) => NearHospital.fromJson(asJson(h))).toList();
  }

  /// [connected]: only hospitals with somebody who can answer.
  Future<Paged<Hospital>> hospitals({String search = '', bool connected = false, int count = 10}) async =>
      Paged.fromJson(
        await _api.get(
          '$_base/hospitals',
          query: {'search': search.trim(), 'connected': connected ? true : null, ..._first(count)},
        ),
        Hospital.fromJson,
      );

  /// Adds a hospital, or changes the one with this [id].
  Future<Hospital> saveHospital(Json body, {int? id}) async => Hospital.fromJson(
    asJson(
      await (id == null ? _api.post('$_base/hospitals', body: body) : _api.patch('$_base/hospitals/$id', body: body)),
    ),
  );

  // --- Calls for help ------------------------------------------------------------

  Future<SosCall> sendSos({
    required SosNeed need,
    required int people,
    required String phone,
    required double latitude,
    required double longitude,
    String? note,
    int? hospitalId,
  }) => _call(
    '',
    body: {
      'need': need.name,
      'people_count': people,
      'phone': phone,
      'note': ?note,
      'latitude': latitude,
      'longitude': longitude,
      'hospital_id': ?hospitalId,
    },
  );

  Future<Paged<SosCall>> calls({required bool open, int count = 50}) async =>
      Paged.fromJson(await _api.get('$_base/sos', query: {'is_open': open, ..._first(count)}), SosCall.fromJson);

  Future<SosCall> call(int id) async => SosCall.fromJson(asJson(await _api.get('$_base/sos/$id')));

  Future<SosCall> accept(int id) => _call('/$id/accept');
  Future<SosCall> writeMessage(int id, String body) => _call('/$id/messages', body: {'body': body});
  Future<SosCall> assign(int id, int hospitalId) => _call('/$id/assign', body: {'hospital_id': hospitalId});
  Future<SosCall> complete(int id, {String? note}) => _call('/$id/complete', body: {'note': note});
  Future<SosCall> cancel(int id) => _call('/$id/cancel');

  /// Gives the call to the next hospital. Returns what happened, in words.
  Future<String> passOn(int id) async =>
      str(asJson(await _api.post('$_base/sos/$id/pass-on'))['message']) ?? 'The next hospital has the call.';

  Future<SosCall> _call(String path, {Object? body}) async =>
      SosCall.fromJson(asJson(await _api.post('$_base/sos$path', body: body)));

  static Map<String, dynamic> _first(int count) => {'page': 1, 'page_size': count};
}
