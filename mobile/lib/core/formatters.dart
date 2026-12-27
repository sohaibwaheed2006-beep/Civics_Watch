import 'package:intl/intl.dart';

final _date = DateFormat('d MMM yyyy');
final _dateTime = DateFormat('d MMM yyyy, HH:mm');
final _short = DateFormat('d MMM, HH:mm');
final _clock = DateFormat('HH:mm');

String formatDate(DateTime? value) => value == null ? '—' : _date.format(value);

String formatDateTime(DateTime? value) => value == null ? '—' : _dateTime.format(value);

/// Day and time, or day and year once it is an older year.
String formatShort(DateTime value) => value.year == DateTime.now().year ? _short.format(value) : _date.format(value);

/// "22:42", with the day when it is not today.
String formatClock(DateTime value) {
  final now = DateTime.now();
  final today = value.year == now.year && value.month == now.month && value.day == now.day;
  return (today ? _clock : _short).format(value);
}

/// "just now", "5 min ago", "3 h ago", "2 days ago", then the date.
String formatRelative(DateTime? value, {DateTime? now}) {
  if (value == null) return '—';
  final diff = (now ?? DateTime.now()).difference(value);
  if (diff.isNegative) return formatDate(value);
  if (diff.inSeconds < 60) return 'just now';
  if (diff.inMinutes < 60) return '${diff.inMinutes} min ago';
  if (diff.inHours < 24) return '${diff.inHours} h ago';
  if (diff.inDays == 1) return 'yesterday';
  if (diff.inDays < 7) return '${diff.inDays} days ago';
  return formatDate(value);
}

/// "Due in 5 hours" / "3 days overdue".
String formatDeadline(DateTime? deadline, {DateTime? now}) {
  if (deadline == null) return 'No deadline';
  final diff = deadline.difference(now ?? DateTime.now());
  final hours = (diff.inMinutes.abs() / 60).round();
  final span = hours < 1
      ? (diff.isNegative ? 'Less than an hour' : 'less than an hour')
      : hours < 48
      ? plural(hours, 'hour')
      : plural((hours / 24).round(), 'day');
  return diff.isNegative ? '$span overdue' : 'Due in $span';
}

/// "3 reports", "1 report".
String plural(int count, String one, [String? many]) => '$count ${count == 1 ? one : many ?? '${one}s'}';

/// "30 min", "30 hours", "4.2 days".
String formatHours(double? hours) {
  if (hours == null) return 'No data';
  if (hours < 1) return '${(hours * 60).round()} min';
  if (hours < 48) return plural(hours.round(), 'hour');
  return '${(hours / 24).toStringAsFixed(1).replaceFirst('.0', '')} days';
}

/// A department's time limit: "24 hours", "3 days".
String formatAllowance(int hours) =>
    hours >= 48 && hours % 24 == 0 ? plural(hours ~/ 24, 'day') : plural(hours, 'hour');

String formatPercent(double? fraction) => fraction == null ? 'No data' : '${(fraction * 100).round()}%';
