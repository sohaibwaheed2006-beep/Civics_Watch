// News an administrator sends by hand, and who can get it.

import 'email_progress.dart';
import 'json.dart';

enum Audience {
  everyone('Everybody'),
  citizens('All citizens'),
  workers('All workers and hospitals');

  const Audience(this.label);
  final String label;

  static Audience parse(Object? value) => values.firstWhere((a) => a.name == value, orElse: () => everyone);
}

/// News an administrator sent by hand.
class Announcement {
  Announcement.fromJson(Json json)
    : id = toInt(json['id']),
      title = str(json['title']) ?? 'Announcement',
      message = str(json['message']) ?? '',
      audience = Audience.parse(json['audience']),
      notified = toInt(json['notified']),
      createdAt = toDate(json['created_at']),
      withdrawnAt = dateOrNull(json['withdrawn_at']),
      emails = EmailProgress.fromJson(json);

  final int id;
  final String title;
  final String message;
  final Audience audience;

  /// How many people got it in the app.
  final int notified;
  final DateTime createdAt;

  /// Set once it was taken back.
  final DateTime? withdrawnAt;
  final EmailProgress emails;
}

/// What the form has to know before anything is written.
class AnnouncementSetup {
  AnnouncementSetup.fromJson(Json json)
    : emailsReady = toBool(json['emails_ready']),
      needsOwnPassword = toBool(json['needs_own_password']),
      _counts = {
        for (final row in asList(json['audiences']).map(asJson))
          Audience.parse(row['audience']): (people: toInt(row['people']), emails: toInt(row['emails'])),
      };

  final bool emailsReady;

  /// The example password is still in use, so sending is locked.
  final bool needsOwnPassword;
  final Map<Audience, ({int people, int emails})> _counts;

  int peopleIn(Audience audience) => _counts[audience]?.people ?? 0;

  /// How many of them an email can reach.
  int emailsIn(Audience audience) => _counts[audience]?.emails ?? 0;
}
