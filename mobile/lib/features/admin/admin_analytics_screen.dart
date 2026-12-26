import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../models/analytics.dart';
import '../../models/report.dart';
import '../../models/report_view.dart';
import '../../services/services.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/async_loader.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/pill_tabs.dart';

/// How many reports, how fast they are fixed, and how often on time. Same
/// figures and colours as the website's analytics page.
class AdminAnalyticsScreen extends StatefulWidget {
  const AdminAnalyticsScreen({super.key});

  @override
  State<AdminAnalyticsScreen> createState() => _AdminAnalyticsScreenState();
}

class _AdminAnalyticsScreenState extends State<AdminAnalyticsScreen> {
  /// Null is all time.
  int? _days = 30;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Analytics')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
            child: PillTabs<int?>(
              tabs: const [
                PillTab<int?>(7, '7 days'),
                PillTab<int?>(30, '30 days'),
                PillTab<int?>(90, '90 days'),
                PillTab<int?>(null, 'All time'),
              ],
              selected: (d) => d == _days,
              onChanged: (d) => setState(() => _days = d),
              minSlot: 78,
            ),
          ),
          Expanded(
            child: AsyncLoader<AnalyticsSummary>(
              key: ValueKey(_days),
              load: () => context.read<Services>().analytics.summary(days: _days),
              errorTitle: 'Could not load analytics',
              builder: (context, a, reload) => RefreshIndicator(
                onRefresh: reload,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(16, 2, 16, 32),
                  children: a.totalReports == 0
                      ? const [
                          EmptyState(
                            icon: Icons.bar_chart,
                            title: 'No reports in this period',
                            message: 'Pick a longer period to see more.',
                          ),
                        ]
                      : [
                          KpiGrid(
                            children: [
                              KpiTile(
                                label: 'Avg resolution time',
                                value: formatHours(a.averageResolutionHours),
                                icon: Icons.timer_outlined,
                                color: AppColors.teal,
                              ),
                              KpiTile(
                                label: 'Resolved on time',
                                value: formatPercent(a.onTimeRate),
                                icon: Icons.verified_outlined,
                                color: AppColors.emerald,
                              ),
                              KpiTile(
                                label: 'Issues resolved',
                                value: '${a.resolvedReports} of ${a.totalReports}',
                                icon: Icons.check_circle_outline,
                                color: AppColors.blue,
                              ),
                              KpiTile(
                                label: 'Past deadline',
                                value: '${a.overdueReports}',
                                icon: Icons.alarm,
                                color: AppColors.rose,
                                onTap: () => context.go('/admin/reports?view=${ReportView.overdue.value}'),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          _DailyCard(points: a.overTime),
                          const SizedBox(height: 14),
                          SectionCard(
                            title: 'Reports by status',
                            icon: Icons.donut_large_outlined,
                            child: _BarList(
                              rows: [
                                for (final status in ReportStatus.values)
                                  (
                                    status.label,
                                    a.byStatus.where((s) => s.status == status).fold(0, (sum, s) => sum + s.count),
                                  ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 14),
                          SectionCard(
                            title: 'Volume by category',
                            icon: Icons.category_outlined,
                            child: _BarList(
                              rows: [
                                for (final c in [...a.byCategory]..sort((x, y) => y.count.compareTo(x.count)))
                                  (c.category.shortLabel, c.count),
                              ],
                            ),
                          ),
                          const SectionHeader('Department performance'),
                          for (final d in a.departments) ...[_DepartmentCard(d), const SizedBox(height: 10)],
                          if (a.departments.isEmpty)
                            Text(
                              'No reports have been routed to a department in this period.',
                              style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                            ),
                        ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Line colours, checked for contrast and colour-blind separation on both
/// surfaces (the website's `--chart-1` and `--chart-2`).
({Color sentIn, Color fixed}) _seriesColors(BuildContext context) => Theme.of(context).brightness == Brightness.dark
    ? (sentIn: const Color(0xFFD9822B), fixed: const Color(0xFF0FA392))
    : (sentIn: const Color(0xFFC26A04), fixed: const Color(0xFF0D9488));

final _dayLabel = DateFormat('d MMM');

class _DailyCard extends StatefulWidget {
  const _DailyCard({required this.points});
  final List<DayCount> points;

  @override
  State<_DailyCard> createState() => _DailyCardState();
}

class _DailyCardState extends State<_DailyCard> {
  bool _table = false;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = _seriesColors(context);
    Widget key(Color color, String label) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 16, height: 3, color: color),
        const SizedBox(width: 6),
        Text(label, style: theme.textTheme.labelMedium),
      ],
    );
    return SectionCard(
      title: 'Reports over time',
      icon: Icons.show_chart,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(spacing: 18, runSpacing: 4, children: [key(colors.sentIn, 'Submitted'), key(colors.fixed, 'Resolved')]),
          const SizedBox(height: 14),
          if (_table)
            _DayTable(widget.points)
          else
            Semantics(
              label: 'Line chart of reports submitted and resolved per day. The same numbers are in the table.',
              child: SizedBox(height: 210, child: _DailyLines(points: widget.points)),
            ),
          const SizedBox(height: 4),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => setState(() => _table = !_table),
              child: Text(_table ? 'Show the chart' : 'Show as a table'),
            ),
          ),
        ],
      ),
    );
  }
}

class _DayTable extends StatelessWidget {
  const _DayTable(this.points);
  final List<DayCount> points;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final head = theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    final cell = theme.textTheme.bodySmall?.copyWith(fontFeatures: const [FontFeature.tabularFigures()]);
    Widget row(String a, String b, String c, TextStyle? style) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 7),
      child: Row(
        children: [
          Expanded(child: Text(a, style: style)),
          SizedBox(
            width: 82,
            child: Text(b, textAlign: TextAlign.right, style: style),
          ),
          SizedBox(
            width: 82,
            child: Text(c, textAlign: TextAlign.right, style: style),
          ),
        ],
      ),
    );
    // Quiet days would only pad the list; the chart shows them.
    final days = points.reversed.where((p) => p.sentIn > 0 || p.fixed > 0).toList();
    return Column(
      children: [
        row('Day', 'Submitted', 'Resolved', head),
        for (final p in days) ...[const Divider(), row(_dayLabel.format(p.day), '${p.sentIn}', '${p.fixed}', cell)],
      ],
    );
  }
}

class _DailyLines extends StatelessWidget {
  const _DailyLines({required this.points});
  final List<DayCount> points;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final colors = _seriesColors(context);
    final muted = theme.textTheme.labelSmall?.copyWith(
      color: scheme.onSurfaceVariant,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    final most = points.fold<int>(0, (m, p) => math.max(m, math.max(p.sentIn, p.fixed)));
    final yStep = most <= 5 ? 1.0 : (most / 4).ceilToDouble();
    // Headroom of one whole tick, so the top label is a clean number.
    final maxY = ((most / yStep).floor() + 1) * yStep;
    final xStep = math.max(1, (points.length / 4).ceil()).toDouble();

    LineChartBarData line(Color color, int Function(DayCount) value) => LineChartBarData(
      spots: [for (final (i, p) in points.indexed) FlSpot(i.toDouble(), value(p).toDouble())],
      color: color,
      barWidth: 2,
      isCurved: false,
      isStrokeCapRound: true,
      isStrokeJoinRound: true,
      dotData: FlDotData(show: points.length == 1),
    );

    return LineChart(
      duration: Duration.zero,
      LineChartData(
        minY: 0,
        maxY: maxY,
        minX: 0,
        maxX: math.max(1, points.length - 1).toDouble(),
        borderData: FlBorderData(show: false),
        gridData: FlGridData(
          drawVerticalLine: false,
          horizontalInterval: yStep,
          getDrawingHorizontalLine: (_) => FlLine(color: scheme.outlineVariant, strokeWidth: 1),
        ),
        titlesData: FlTitlesData(
          topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
          rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
          leftTitles: AxisTitles(
            sideTitles: SideTitles(
              showTitles: true,
              reservedSize: 28,
              interval: yStep,
              getTitlesWidget: (value, meta) {
                // Only whole ticks; fl_chart also offers the axis bounds.
                if (value % yStep != 0) return const SizedBox.shrink();
                return SideTitleWidget(
                  meta: meta,
                  child: Text('${value.toInt()}', style: muted),
                );
              },
            ),
          ),
          bottomTitles: AxisTitles(
            sideTitles: SideTitles(
              showTitles: true,
              reservedSize: 28,
              interval: xStep,
              getTitlesWidget: (value, meta) {
                final i = value.round();
                // The last label would collide with the one before it.
                final crowded = i != 0 && i % xStep != 0;
                if (i < 0 || i >= points.length || value != i.toDouble() || crowded) return const SizedBox.shrink();
                return SideTitleWidget(
                  meta: meta,
                  fitInside: SideTitleFitInsideData.fromTitleMeta(meta),
                  child: Text(_dayLabel.format(points[i].day), style: muted),
                );
              },
            ),
          ),
        ),
        lineTouchData: LineTouchData(
          getTouchedSpotIndicator: (bar, indexes) => [
            for (final _ in indexes)
              TouchedSpotIndicatorData(
                FlLine(color: scheme.outline, strokeWidth: 1),
                FlDotData(
                  getDotPainter: (spot, percent, bar, index) => FlDotCirclePainter(
                    radius: 5,
                    color: bar.color ?? colors.sentIn,
                    strokeWidth: 2,
                    strokeColor: scheme.surface,
                  ),
                ),
              ),
          ],
          touchTooltipData: LineTouchTooltipData(
            fitInsideHorizontally: true,
            fitInsideVertically: true,
            tooltipBorderRadius: BorderRadius.circular(AppRadius.control),
            getTooltipColor: (_) => scheme.inverseSurface,
            getTooltipItems: (spots) => [
              for (final (i, s) in spots.indexed)
                LineTooltipItem(
                  i == 0 ? '${_dayLabel.format(points[s.x.round()].day)}\n' : '',
                  theme.textTheme.labelSmall!.copyWith(color: scheme.onInverseSurface),
                  textAlign: TextAlign.left,
                  children: [
                    TextSpan(
                      text: '${s.y.toInt()} ${s.barIndex == 0 ? 'submitted' : 'resolved'}',
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                    ),
                  ],
                ),
            ],
          ),
        ),
        lineBarsData: [line(colors.sentIn, (p) => p.sentIn), line(colors.fixed, (p) => p.fixed)],
      ),
    );
  }
}

/// Bars on a shared baseline with the number at the end.
class _BarList extends StatelessWidget {
  const _BarList({required this.rows});
  final List<(String, int)> rows;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final most = rows.fold<int>(1, (m, r) => math.max(m, r.$2));
    final bar = _seriesColors(context).fixed;
    return Column(
      children: [
        for (final (label, value) in rows)
          MergeSemantics(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                children: [
                  SizedBox(
                    width: 108,
                    child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: value == 0
                        ? const SizedBox(height: 14)
                        : FractionallySizedBox(
                            alignment: Alignment.centerLeft,
                            widthFactor: math.max(value / most, 0.02),
                            child: Container(
                              height: 14,
                              decoration: BoxDecoration(
                                color: bar,
                                borderRadius: const BorderRadius.horizontal(right: Radius.circular(4)),
                              ),
                            ),
                          ),
                  ),
                  SizedBox(
                    width: 36,
                    child: Text(
                      '$value',
                      textAlign: TextAlign.right,
                      style: theme.textTheme.labelMedium?.copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _DepartmentCard extends StatelessWidget {
  const _DepartmentCard(this.metric);
  final DepartmentMetric metric;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    Widget figure(String label, String value, {bool alert = false}) => Expanded(
      child: MergeSemantics(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              value,
              style: theme.textTheme.titleSmall?.copyWith(
                color: alert ? Tone.of(context, AppColors.rose).text : null,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
            Text(label, style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
          ],
        ),
      ),
    );
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const IconTile(Icons.apartment_outlined, color: AppColors.indigo, size: 34),
              const SizedBox(width: 10),
              Expanded(child: Text(metric.departmentName, style: theme.textTheme.titleSmall)),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              figure('Resolved', '${metric.resolvedReports} of ${metric.totalReports}'),
              figure('On time', formatPercent(metric.onTimeRate)),
              figure('Average', formatHours(metric.averageResolutionHours)),
              figure('Overdue', '${metric.overdueReports}', alert: metric.overdueReports > 0),
            ],
          ),
        ],
      ),
    );
  }
}
