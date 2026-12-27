/** The numbers behind the charts and the admin's dashboard. */
import { apiClient, toList } from '@/lib/api-client';
import { fromServerCategory } from '@/lib/category-names';
import { formatCategoryShort, formatStatus } from '@/lib/formatters';
import { STATUS_ORDER } from '@/lib/constants';
import {
  AnalyticsSummary, CategoryCount, DepartmentMetric, StatusCount, TimeSeriesDataPoint,
} from '@/types/analytics';
import { ReportStatus } from '@/types/report';

const DAY_MS = 86_400_000;

const isoDay = (at: number) => new Date(at).toISOString().slice(0, 10);

/**
 * The API leaves out days on which nothing happened. Put them back as zeros,
 * so a line chart does not draw a slope across a quiet week.
 */
export function fillDays(points: TimeSeriesDataPoint[], from?: string, to: string = isoDay(Date.now())) {
  const start = from ?? points[0]?.date;
  if (!start) return [];
  const byDay = new Map(points.map((p) => [p.date, p]));
  const last = [to, points[points.length - 1]?.date ?? to].sort()[1];
  const out: TimeSeriesDataPoint[] = [];
  for (let at = Date.parse(start); at <= Date.parse(last); at += DAY_MS) {
    const date = isoDay(at);
    out.push(byDay.get(date) ?? { date, submitted: 0, resolved: 0 });
  }
  return out;
}

export const analyticsService = {
  /** Everything on the analytics page, for the last `days` days or all time. */
  async getAnalyticsSummary(days?: number): Promise<AnalyticsSummary> {
    const from = days ? isoDay(Date.now() - (days - 1) * DAY_MS) : undefined;
    const params = from ? { dateFrom: `${from}T00:00:00Z` } : undefined;
    const [overviewR, statusR, categoryR, timeR, deptR] = await Promise.all([
      apiClient.get('/analytics/overview', { params }),
      apiClient.get('/analytics/reports-by-status', { params }),
      apiClient.get('/analytics/reports-by-category', { params }),
      apiClient.get('/analytics/reports-over-time', { params }),
      apiClient.get('/analytics/department-performance', { params }),
    ]);
    const overview = (overviewR.data ?? {}) as Record<string, number | null>;

    const counts = new Map(
      toList<{ status: ReportStatus; count: number }>(statusR.data).map((b) => [b.status, b.count])
    );
    const byStatus: StatusCount[] = STATUS_ORDER.map((status) => ({
      status, label: formatStatus(status), count: counts.get(status) ?? 0,
    }));

    const byCategory: CategoryCount[] = toList<{ category: string; count: number }>(categoryR.data)
      .map((b) => {
        const category = fromServerCategory(b.category);
        return { category, label: formatCategoryShort(category), count: b.count };
      })
      .sort((a, b) => b.count - a.count);

    const overTime = toList<{ day: string; count: number; resolved?: number }>(timeR.data).map((b) => ({
      date: b.day, submitted: b.count, resolved: b.resolved ?? 0,
    }));

    const departmentPerformance: DepartmentMetric[] = toList<{
      departmentId: number;
      departmentName: string;
      totalReports: number;
      resolvedReports: number;
      overdueReports: number;
      averageResolutionHours: number | null;
      onTimeRate?: number | null;
    }>(deptR.data).map((d) => ({
      departmentId: String(d.departmentId),
      departmentName: d.departmentName,
      totalAssigned: d.totalReports,
      resolvedCount: d.resolvedReports,
      overdueCount: d.overdueReports,
      avgResolutionHours: d.averageResolutionHours,
      onTimeRate: d.onTimeRate ?? null,
    }));

    return {
      totalReports: Number(overview.totalReports ?? 0),
      resolvedReports: Number(overview.resolvedReports ?? 0),
      overdueReports: Number(overview.overdueReports ?? 0),
      avgResolutionHours: overview.averageResolutionHours ?? null,
      onTimeRate: overview.onTimeRate ?? null,
      byStatus,
      byCategory,
      overTime: fillDays(overTime, from),
      departmentPerformance,
    };
  },
};
