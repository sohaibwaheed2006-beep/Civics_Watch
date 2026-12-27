import 'json.dart';

/// How far the emails of an alert or an announcement are.
class EmailProgress {
  EmailProgress.fromJson(Json json)
    : status = str(json['email_status']) ?? 'off',
      total = toInt(json['email_total']),
      sent = toInt(json['email_sent']),
      failed = toInt(json['email_failed']),
      nextAt = dateOrNull(json['email_next_at']),
      problem = str(json['email_problem']);

  /// off, sending, done or stopped.
  final String status;
  final int total;
  final int sent;
  final int failed;
  final DateTime? nextAt;
  final String? problem;

  bool get isSending => status == 'sending';

  /// Emails are left, and they do not go out by themselves right now.
  bool get isStuck => status == 'stopped' || (isSending && problem != null);
}
