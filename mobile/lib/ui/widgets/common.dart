// Small building blocks for every screen: labels, cards, banners, empty and
// error pages, messages.

import 'package:material_ui/material_ui.dart';

import '../../core/api_error.dart';
import '../../models/report.dart';
import '../../models/user.dart';
import '../meta.dart';
import '../theme.dart';

/// A small tinted label.
class Pill extends StatelessWidget {
  const Pill({super.key, required this.label, required this.color, this.icon, this.dense = false});

  final String label;
  final Color color;
  final IconData? icon;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    final tone = Tone.of(context, color);
    return Container(
      padding: EdgeInsets.symmetric(horizontal: dense ? 7 : 9, vertical: dense ? 2.5 : 4),
      decoration: BoxDecoration(
        color: tone.background,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: tone.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[Icon(icon, size: dense ? 12 : 13, color: tone.text), const SizedBox(width: 4)],
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: dense ? 11 : 12, fontWeight: FontWeight.w600, height: 1.25, color: tone.text),
            ),
          ),
        ],
      ),
    );
  }
}

class StatusBadge extends StatelessWidget {
  const StatusBadge(this.status, {super.key, this.dense = false});
  final ReportStatus status;
  final bool dense;

  @override
  Widget build(BuildContext context) => Pill(label: status.label, color: status.color, icon: status.icon, dense: dense);
}

class PriorityBadge extends StatelessWidget {
  const PriorityBadge(this.priority, {super.key, this.dense = false});
  final ReportPriority priority;
  final bool dense;

  @override
  Widget build(BuildContext context) => Semantics(
    label: '${priority.label} priority',
    excludeSemantics: true,
    child: Pill(
      label: priority.label,
      color: priority.color,
      icon: priority == ReportPriority.urgent ? Icons.priority_high : Icons.flag_outlined,
      dense: dense,
    ),
  );
}

class CategoryPill extends StatelessWidget {
  const CategoryPill(this.category, {super.key, this.dense = false});
  final ReportCategory category;
  final bool dense;

  @override
  Widget build(BuildContext context) =>
      Pill(label: category.shortLabel, color: category.color, icon: category.icon, dense: dense);
}

class RoleBadge extends StatelessWidget {
  const RoleBadge(this.user, {super.key, this.dense = false});
  final User user;
  final bool dense;

  @override
  Widget build(BuildContext context) => user.isHospitalStaff
      ? Pill(label: 'Hospital staff', color: AppColors.sky, icon: Icons.local_hospital_outlined, dense: dense)
      : Pill(label: user.role.label, color: user.role.color, icon: user.role.icon, dense: dense);
}

/// A rounded square with an icon on a tint of its colour.
class IconTile extends StatelessWidget {
  const IconTile(this.icon, {super.key, required this.color, this.size = 40});
  final IconData icon;
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color.withValues(alpha: dark ? 0.24 : 0.12),
        borderRadius: BorderRadius.circular(size * 0.27),
      ),
      child: Icon(icon, color: dark ? Color.lerp(color, Colors.white, 0.35) : color, size: size * 0.52),
    );
  }
}

/// The icon of a kind of problem. Stands in for reports without a photo.
class CategoryIconTile extends StatelessWidget {
  const CategoryIconTile(this.category, {super.key, this.size = 48});
  final ReportCategory category;
  final double size;

  @override
  Widget build(BuildContext context) => IconTile(category.icon, color: category.color, size: size);
}

/// A card with an optional icon + title header.
class SectionCard extends StatelessWidget {
  const SectionCard({
    super.key,
    this.title,
    this.icon,
    this.trailing,
    this.subtitle,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.color,
    this.borderColor,
  });

  final String? title;
  final String? subtitle;
  final IconData? icon;
  final Widget? trailing;
  final Widget child;
  final EdgeInsets padding;
  final Color? color;
  final Color? borderColor;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      color: color,
      shape: borderColor == null
          ? null
          : RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppRadius.card),
              side: BorderSide(color: borderColor!),
            ),
      child: Padding(
        padding: padding,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (title != null) ...[
              Row(
                children: [
                  if (icon != null) ...[
                    Icon(icon, size: 18, color: theme.colorScheme.primary),
                    const SizedBox(width: 8),
                  ],
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(title!, style: theme.textTheme.titleSmall?.copyWith(fontSize: 15)),
                    ),
                  ),
                  ?trailing,
                ],
              ),
              if (subtitle != null) ...[
                const SizedBox(height: 4),
                Text(
                  subtitle!,
                  style: theme.textTheme.bodySmall?.copyWith(height: 1.4, color: theme.colorScheme.onSurfaceVariant),
                ),
              ],
              const SizedBox(height: 12),
            ],
            child,
          ],
        ),
      ),
    );
  }
}

/// A KPI number with a label and icon. Tap it to open the matching list.
class KpiTile extends StatelessWidget {
  const KpiTile({
    super.key,
    required this.label,
    required this.value,
    required this.icon,
    required this.color,
    this.onTap,
  });

  final String label;
  final String value;
  final IconData icon;
  final Color color;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: MergeSemantics(
        child: Semantics(
          button: onTap != null,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          label,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                        ),
                        const SizedBox(height: 4),
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.centerLeft,
                          child: Text(
                            value,
                            maxLines: 1,
                            style: theme.textTheme.headlineSmall?.copyWith(
                              fontFeatures: const [FontFeature.tabularFigures()],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 6),
                  IconTile(icon, color: color, size: 38),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// [KpiTile]s two to a row, four on a wide screen. Tiles in a row are equally
/// tall.
class KpiGrid extends StatelessWidget {
  const KpiGrid({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final columns = constraints.maxWidth > 700 ? 4 : 2;
      return Column(
        children: [
          for (var i = 0; i < children.length; i += columns) ...[
            if (i > 0) const SizedBox(height: 10),
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (var c = 0; c < columns; c++) ...[
                    if (c > 0) const SizedBox(width: 10),
                    Expanded(child: i + c < children.length ? children[i + c] : const SizedBox()),
                  ],
                ],
              ),
            ),
          ],
        ],
      );
    },
  );
}

enum BannerKind { info, success, warning, error }

/// A tinted notice with an icon, title, message and optional actions.
class InfoBanner extends StatelessWidget {
  const InfoBanner({
    super.key,
    required this.kind,
    this.title,
    required this.message,
    this.actions = const [],
    this.icon,
  });

  final BannerKind kind;
  final String? title;
  final String message;
  final List<Widget> actions;

  /// Replaces the usual icon of this [kind].
  final IconData? icon;

  Color get _color => switch (kind) {
    BannerKind.info => AppColors.teal,
    BannerKind.success => AppColors.emerald,
    BannerKind.warning => AppColors.amber,
    BannerKind.error => AppColors.rose,
  };

  IconData get _icon => switch (kind) {
    BannerKind.info => Icons.info_outline,
    BannerKind.success => Icons.check_circle_outline,
    BannerKind.warning => Icons.warning_amber_rounded,
    BannerKind.error => Icons.error_outline,
  };

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final color = _color;
    final textColor = dark ? Color.lerp(color, Colors.white, 0.62)! : Color.lerp(color, Colors.black, 0.45)!;
    return Semantics(
      liveRegion: kind == BannerKind.error,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: color.withValues(alpha: dark ? 0.16 : 0.08),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: color.withValues(alpha: 0.3)),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon ?? _icon, size: 20, color: dark ? textColor : color),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (title != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 3),
                      child: Text(
                        title!,
                        style: TextStyle(fontWeight: FontWeight.w700, color: textColor, fontSize: 14),
                      ),
                    ),
                  Text(message, style: TextStyle(color: textColor, fontSize: 13, height: 1.4)),
                  if (actions.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Wrap(spacing: 8, runSpacing: 8, children: actions),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.title, this.message, this.icon = Icons.inbox_outlined, this.action});

  final String title;
  final String? message;
  final IconData icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 40),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 64,
              height: 64,
              decoration: BoxDecoration(
                color: theme.colorScheme.primary.withValues(alpha: 0.1),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, size: 30, color: theme.colorScheme.primary),
            ),
            const SizedBox(height: 14),
            Text(title, textAlign: TextAlign.center, style: theme.textTheme.titleMedium),
            if (message != null) ...[
              const SizedBox(height: 6),
              Text(
                message!,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(height: 1.4, color: theme.colorScheme.onSurfaceVariant),
              ),
            ],
            if (action != null) ...[const SizedBox(height: 16), action!],
          ],
        ),
      ),
    );
  }
}

class ErrorView extends StatelessWidget {
  const ErrorView({super.key, required this.error, this.onRetry, this.title = 'Something went wrong'});

  final Object error;
  final VoidCallback? onRetry;
  final String title;

  @override
  Widget build(BuildContext context) => EmptyState(
    icon: Icons.cloud_off_outlined,
    title: title,
    message: ApiException.from(error).message,
    action: onRetry == null
        ? null
        : FilledButton.tonalIcon(onPressed: onRetry, icon: const Icon(Icons.refresh), label: const Text('Try again')),
  );
}

class UserAvatar extends StatelessWidget {
  const UserAvatar({super.key, required this.name, this.role = Role.citizen, this.radius = 20});

  final String? name;
  final Role role;
  final double radius;

  String get _initials {
    final parts = (name ?? '').trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts.first[0].toUpperCase();
    return (parts.first[0] + parts.last[0]).toUpperCase();
  }

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: CircleAvatar(
      radius: radius,
      backgroundColor: Tone.of(context, role.color).background,
      child: Text(
        _initials,
        textScaler: TextScaler.noScaling,
        style: TextStyle(
          color: Tone.of(context, role.color).text,
          fontWeight: FontWeight.w700,
          fontSize: radius * 0.72,
        ),
      ),
    ),
  );
}

/// A label above a value, used in detail cards.
class InfoRow extends StatelessWidget {
  const InfoRow({super.key, required this.label, required this.value, this.icon, this.leading, this.color});

  final String label;
  final String value;
  final IconData? icon;

  /// Something larger than an [icon], such as an avatar.
  final Widget? leading;

  /// Colours the value when it needs attention.
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(
          crossAxisAlignment: leading == null ? CrossAxisAlignment.start : CrossAxisAlignment.center,
          children: [
            if (leading != null) ...[
              leading!,
              const SizedBox(width: 12),
            ] else if (icon != null) ...[
              Icon(icon, size: 18, color: theme.colorScheme.onSurfaceVariant),
              const SizedBox(width: 10),
            ],
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(label, style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                  const SizedBox(height: 2),
                  Text(
                    value,
                    style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600, color: color),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A section heading inside a scrolling page.
class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.action, this.onAction});
  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(top: action == null ? 24 : 14, bottom: action == null ? 10 : 2),
    child: Row(
      children: [
        Expanded(
          child: Semantics(header: true, child: Text(title, style: Theme.of(context).textTheme.titleMedium)),
        ),
        if (action != null) TextButton(onPressed: onAction, child: Text(action!)),
      ],
    ),
  );
}

/// A main button that shows a spinner in place while it works.
class SubmitButton extends StatelessWidget {
  const SubmitButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.busy = false,
    this.icon,
    this.style,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  final IconData? icon;
  final ButtonStyle? style;

  @override
  Widget build(BuildContext context) => FilledButton(
    style: style,
    onPressed: busy ? null : onPressed,
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (busy)
          const SizedBox(
            width: 18,
            height: 18,
            child: CircularProgressIndicator(strokeWidth: 2.4, semanticsLabel: 'Working'),
          )
        else if (icon != null)
          Icon(icon, size: 18),
        if (busy || icon != null) const SizedBox(width: 8),
        Flexible(child: Text(label, textAlign: TextAlign.center)),
      ],
    ),
  );
}

void showSnack(BuildContext context, String message, {bool error = false}) {
  final messenger = ScaffoldMessenger.maybeOf(context);
  if (messenger == null) return;
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(message, style: error ? const TextStyle(color: Colors.white) : null),
        backgroundColor: error ? const Color(0xFFC8193F) : null,
      ),
    );
}

void showError(BuildContext context, Object error) => showSnack(context, ApiException.from(error).message, error: true);
