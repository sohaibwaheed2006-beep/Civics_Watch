import '../core/emergency_guide.dart';
import '../core/formatters.dart';
import 'json.dart';

export '../core/emergency_guide.dart';

enum AlertSource {
  usgs('US Geological Survey'),
  pmd('Pakistan Meteorological Department'),
  gdacs('GDACS (United Nations and European Commission)'),
  admin('CivicWatch administrator'),
  practice('Practice, not real');

  const AlertSource(this.label);
  final String label;

  static AlertSource? parse(Object? value) => values.where((s) => s.name == value).firstOrNull;
}

/// A disaster alert as everybody sees it.
class EmergencyAlert {
  EmergencyAlert.fromJson(Json json)
    : id = toInt(json['id']),
      kind = EmergencyKind.parse(json['kind']),
      title = str(json['title']) ?? 'Emergency alert',
      area = str(json['area']) ?? '',
      message = str(json['message']) ?? '',
      source = AlertSource.parse(json['source']),
      sourceUrl = str(json['source_url']),
      startedAt = toDate(json['started_at']),
      announcedAt = dateOrNull(json['announced_at']),
      expiresAt = toDate(json['expires_at']),
      endedAt = dateOrNull(json['ended_at']);

  final int id;
  final EmergencyKind? kind;
  final String title;
  final String area;
  final String message;
  final AlertSource? source;
  final String? sourceUrl;
  final DateTime startedAt;

  /// Missing while an administrator still has to decide about it.
  final DateTime? announcedAt;
  final DateTime expiresAt;
  final DateTime? endedAt;

  /// Announced and still going on.
  bool get isActive => announcedAt != null && endedAt == null && expiresAt.isAfter(DateTime.now());
  bool get isPractice => source == AlertSource.practice;
}

/// With what only an administrator needs.
class AdminAlert extends EmergencyAlert {
  AdminAlert.fromJson(super.json)
    : writtenByAi = toBool(json['written_by_ai']),
      heldBecause = str(json['held_because']),
      emailStatus = str(json['email_status']) ?? 'off',
      emailTotal = toInt(json['email_total']),
      emailSent = toInt(json['email_sent']),
      emailFailed = toInt(json['email_failed']),
      emailNextAt = dateOrNull(json['email_next_at']),
      emailProblem = str(json['email_problem']),
      super.fromJson();

  final bool writtenByAi;
  final String? heldBecause;

  /// off, sending, done or stopped.
  final String emailStatus;
  final int emailTotal;
  final int emailSent;
  final int emailFailed;
  final DateTime? emailNextAt;
  final String? emailProblem;
}

/// A hospital with its distance from a place.
class NearHospital {
  NearHospital.fromJson(Json json)
    : id = toInt(json['id']),
      name = str(json['name']) ?? 'Hospital',
      city = str(json['city']),
      address = str(json['address']),
      phone = str(json['phone']),
      latitude = toDouble(json['latitude']),
      longitude = toDouble(json['longitude']),
      distanceKm = toDouble(json['distance_km']),
      answersHere = toBool(json['answers_here']);

  final int id;
  final String name;
  final String? city;
  final String? address;
  final String? phone;
  final double latitude;
  final double longitude;
  final double distanceKm;

  /// Somebody there has an account and can answer an SOS.
  final bool answersHere;
}

/// A hospital as administrators manage it.
class Hospital {
  const Hospital({
    required this.id,
    required this.name,
    this.city,
    this.address,
    this.phone,
    this.latitude = 0,
    this.longitude = 0,
    this.isActive = true,
    this.staffCount = 0,
  });

  Hospital.fromJson(Json json)
    : id = toInt(json['id']),
      name = str(json['name']) ?? 'Hospital',
      city = str(json['city']),
      address = str(json['address']),
      phone = str(json['phone']),
      latitude = toDouble(json['latitude']),
      longitude = toDouble(json['longitude']),
      isActive = toBool(json['is_active'], true),
      staffCount = toInt(json['staff_count']);

  final int id;
  final String name;
  final String? city;
  final String? address;
  final String? phone;
  final double latitude;
  final double longitude;
  final bool isActive;
  final int staffCount;
}

enum SosNeed {
  injured('Injured', 'injured'),
  ill('Ill', 'ill'),
  trapped('Trapped', 'trapped'),
  other('Other help', 'in need of help');

  const SosNeed(this.label, this.words);
  final String label;

  /// As in "3 people injured".
  final String words;

  static SosNeed parse(Object? value) => values.firstWhere((n) => n.name == value, orElse: () => other);
}

enum SosUrgency {
  critical('Critical'),
  high('Urgent'),
  normal('Can wait');

  const SosUrgency(this.label);
  final String label;

  static SosUrgency parse(Object? value) => values.firstWhere((u) => u.name == value, orElse: () => high);
}

enum SosStatus {
  sent('Waiting for an answer'),
  accepted('Hospital is helping'),
  completed('Help was given'),
  cancelled('Cancelled');

  const SosStatus(this.label);
  final String label;

  static SosStatus parse(Object? value) => values.firstWhere((s) => s.name == value, orElse: () => sent);
}

/// One line in the story of a call: a step, or a message.
class SosEvent {
  SosEvent.fromJson(Json json)
    : id = toInt(json['id']),
      kind = str(json['kind']) ?? 'message',
      body = str(json['body']) ?? '',
      createdAt = toDate(json['created_at']),
      by = str(json['by']) ?? 'system',
      name = str(json['name']);

  final int id;

  /// sent, given, unanswered, accepted, message, completed or cancelled.
  final String kind;
  final String body;
  final DateTime createdAt;

  /// system, citizen, hospital or admin.
  final String by;
  final String? name;

  bool get isMessage => kind == 'message';
}

/// A call for medical help.
class SosCall {
  SosCall.fromJson(Json json)
    : id = toInt(json['id']),
      need = SosNeed.parse(json['need']),
      peopleCount = toInt(json['people_count'], 1),
      phone = str(json['phone']) ?? '',
      note = str(json['note']),
      latitude = toDouble(json['latitude']),
      longitude = toDouble(json['longitude']),
      urgency = SosUrgency.parse(json['urgency']),
      summary = str(json['summary']),
      status = SosStatus.parse(json['status']),
      citizenName = str(json['citizen_name']) ?? 'Somebody',
      workerName = str(json['worker_name']),
      hospital = json['hospital'] == null ? null : NearHospital.fromJson(asJson(json['hospital'])),
      createdAt = toDate(json['created_at']),
      passesOnAt = dateOrNull(json['passes_on_at']),
      escalatedAt = dateOrNull(json['escalated_at']),
      acceptedAt = dateOrNull(json['accepted_at']),
      events = asList(json['events']).map((e) => SosEvent.fromJson(asJson(e))).toList();

  final int id;
  final SosNeed need;
  final int peopleCount;
  final String phone;
  final String? note;
  final double latitude;
  final double longitude;
  final SosUrgency urgency;

  /// One line for the hospital, written by the AI from the caller's note.
  final String? summary;
  final SosStatus status;
  final String citizenName;
  final String? workerName;
  final NearHospital? hospital;
  final DateTime createdAt;

  /// When it goes to the next hospital if nobody answers.
  final DateTime? passesOnAt;

  /// Set once every hospital nearby was asked and none answered.
  final DateTime? escalatedAt;
  final DateTime? acceptedAt;
  final List<SosEvent> events;

  bool get isOpen => status == SosStatus.sent || status == SosStatus.accepted;

  /// "3 people injured"
  String get inShort => '${plural(peopleCount, 'person', 'people')} ${need.words}';
}

/// What a signed-in app asks for every few seconds.
class EmergencyNow {
  EmergencyNow.fromJson(Json json)
    : alerts = asList(json['alerts']).map((a) => EmergencyAlert.fromJson(asJson(a))).toList(),
      mySos = json['my_sos'] == null ? null : SosCall.fromJson(asJson(json['my_sos'])),
      openCalls = toInt(json['open_calls']),
      waitingAlerts = toInt(json['waiting_alerts']);

  final List<EmergencyAlert> alerts;
  final SosCall? mySos;

  /// Unanswered calls for this hospital, or for an administrator.
  final int openCalls;

  /// Alerts an administrator must decide about.
  final int waitingAlerts;
}

class SourceState {
  SourceState.fromJson(Json json)
    : source = AlertSource.parse(json['source']),
      answeredAt = dateOrNull(json['answered_at']),
      isWorking = json['is_working'] == null ? null : toBool(json['is_working']);

  final AlertSource? source;
  final DateTime? answeredAt;

  /// Null before it was asked for the first time.
  final bool? isWorking;
}

/// How the system is set up, for administrators.
class EmergencyStatus {
  EmergencyStatus.fromJson(Json json)
    : autoAlerts = toBool(json['auto_alerts'], true),
      isWatching = toBool(json['is_watching'], true),
      emailsReady = toBool(json['emails_ready'], true),
      emailAccounts = toInt(json['email_accounts']),
      connectedHospitals = toInt(json['connected_hospitals']),
      practiceAllowed = toBool(json['practice_allowed']),
      needsOwnPassword = toBool(json['needs_own_password']),
      answerMinutes = toInt(json['answer_minutes'], 5),
      sources = asList(json['sources']).map((s) => SourceState.fromJson(asJson(s))).toList(),
      waiting = asList(json['waiting']).map((a) => AdminAlert.fromJson(asJson(a))).toList();

  final bool autoAlerts;
  final bool isWatching;
  final bool emailsReady;
  final int emailAccounts;
  final int connectedHospitals;
  final bool practiceAllowed;

  /// The example password is still in use, so changes are locked.
  final bool needsOwnPassword;
  final int answerMinutes;
  final List<SourceState> sources;
  final List<AdminAlert> waiting;
}

/// Map data sometimes lists two numbers; a phone can dial one.
Uri telUri(String phone) =>
    Uri(scheme: 'tel', path: phone.split(RegExp('[;,/]')).first.replaceAll(RegExp(r'[^\d+]'), ''));

/// "1.4 km", "23 km".
String formatDistance(double km) => km < 10 ? '${km.toStringAsFixed(1)} km' : '${km.round()} km';
