/** The numbers behind the charts. */
import { ReportCategory, ReportStatus } from './report';

export interface StatusCount {
  status: ReportStatus;
  label: string;
  count: number;
}

export interface CategoryCount {
  category: ReportCategory;
  label: string;
  count: number;
}

export interface TimeSeriesDataPoint {
  /** Calendar day, YYYY-MM-DD. */
  date: string;
  submitted: number;
  resolved: number;
}

export interface DepartmentMetric {
  departmentId: string;
  departmentName: string;
  totalAssigned: number;
  resolvedCount: number;
  overdueCount: number;
  avgResolutionHours: number | null;
  /** Share (0 to 1) of finished reports that met their deadline. */
  onTimeRate: number | null;
}

export interface AnalyticsSummary {
  totalReports: number;
  resolvedReports: number;
  overdueReports: number;
  avgResolutionHours: number | null;
  /** Share (0 to 1) of finished reports that met their deadline. */
  onTimeRate: number | null;
  byStatus: StatusCount[];
  byCategory: CategoryCount[];
  overTime: TimeSeriesDataPoint[];
  departmentPerformance: DepartmentMetric[];
}