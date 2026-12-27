/** The helpers in src/lib: texts, rights and errors. */
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  formatDate,
  formatCategory,
  formatStatus,
  formatCoordinates,
  formatFileSize,
} from '@/lib/formatters';
import {
  canReopenReport,
  canUpvoteReport,
  canWithdrawReport,
  getPermittedStatusTransitions,
} from '@/lib/permissions';
import { parseApiError } from '@/lib/api-errors';
import { STATUS_ORDER } from '@/lib/constants';
import { fillDays } from '@/services/analytics-service';
import { User } from '@/types/auth';
import { Report, ReportStatus } from '@/types/report';

describe('Formatting Utilities', () => {
  it('formats dates accurately', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('2026-10-10T08:00:00Z')).toContain('2026');
  });

  it('formats report categories and statuses', () => {
    expect(formatCategory('road_damage')).toBe('Road Damage / Pothole');
    expect(formatCategory('streetlight')).toBe('Streetlight Outage');
    expect(formatStatus('in_progress')).toBe('In Progress');
  });

  it('formats coordinates and file sizes', () => {
    expect(formatCoordinates(40.7128, -74.006)).toBe('40.71280, -74.00600');
    expect(formatCoordinates(undefined, undefined)).toBe('No GPS data');
    expect(formatFileSize(1024)).toBe('1 KB');
    expect(formatFileSize(1048576)).toBe('1 MB');
  });
});

describe('Permission and Access Rules', () => {
  const citizenUser: User = {
    id: 'user-c1',
    email: 'c@example.com',
    fullName: 'Citizen One',
    role: 'citizen',
    isActive: true,
    createdAt: '2026-01-01',
  };

  const adminUser: User = {
    id: 'user-a1',
    email: 'a@example.com',
    fullName: 'Admin One',
    role: 'admin',
    isActive: true,
    createdAt: '2026-01-01',
  };

  const workerUser: User = {
    id: 'user-w1',
    email: 'w@example.com',
    fullName: 'Worker One',
    role: 'worker',
    isActive: true,
    createdAt: '2026-01-01',
  };

  const sampleReport: Report = {
    id: 'rep-1',
    title: 'Test Pothole',
    description: 'Deep road hazard',
    category: 'road_damage',
    status: 'submitted',
    priority: 'medium',
    latitude: 40.7,
    longitude: -74.0,
    photos: [],
    citizenId: 'user-c1',
    citizenName: 'Citizen One',
    citizenEmail: 'c@example.com',
    upvotesCount: 0,
    createdAt: '2026-10-10',
    updatedAt: '2026-10-10',
  };

  it('lets citizens withdraw only their own reports, and only before work starts', () => {
    expect(canWithdrawReport(citizenUser, sampleReport)).toBe(true);

    // Another citizen cannot
    const otherCitizen: User = { ...citizenUser, id: 'user-c2' };
    expect(canWithdrawReport(otherCitizen, sampleReport)).toBe(false);

    // After in_progress, citizen cannot withdraw
    const inProgressReport: Report = { ...sampleReport, status: 'in_progress' };
    expect(canWithdrawReport(citizenUser, inProgressReport)).toBe(false);
  });

  it('lets citizens back other reports, and reopen only their own finished ones', () => {
    const otherCitizen: User = { ...citizenUser, id: 'user-c2' };
    expect(canUpvoteReport(citizenUser, sampleReport)).toBe(false);
    expect(canUpvoteReport(otherCitizen, sampleReport)).toBe(true);
    expect(canUpvoteReport(adminUser, sampleReport)).toBe(false);

    const resolved: Report = { ...sampleReport, status: 'resolved' };
    expect(canReopenReport(citizenUser, resolved)).toBe(true);
    expect(canReopenReport(citizenUser, sampleReport)).toBe(false);
    expect(canReopenReport(otherCitizen, resolved)).toBe(false);
  });

  it('computes permitted status transitions per role', () => {
    expect(getPermittedStatusTransitions(null, 'submitted')).toEqual([]);

    const workerTransitions = getPermittedStatusTransitions(workerUser, 'assigned');
    expect(workerTransitions).toEqual(['in_progress']);

    const workerInProgress = getPermittedStatusTransitions(workerUser, 'in_progress');
    expect(workerInProgress).toEqual(['resolved']);
  });

  it('offers an administrator exactly what the server allows', () => {
    const server = readFileSync('app/services/reports/report_workflow_service.py', 'utf-8');
    const table = server.slice(server.indexOf('ALLOWED_TRANSITIONS: dict'), server.indexOf('def _check_permission'));
    const rows = [...table.matchAll(/ReportStatus\.(\w+): frozenset\(([\s\S]*?)\),/g)];
    expect(rows).toHaveLength(STATUS_ORDER.length);
    for (const [, from, to] of rows) {
      const allowed = [...to.matchAll(/ReportStatus\.(\w+)/g)].map((m) => m[1].toLowerCase());
      const offered = getPermittedStatusTransitions(adminUser, from.toLowerCase() as ReportStatus);
      expect([...offered].sort(), from).toEqual(allowed.sort());
    }
  });
});

describe('API Error Parser', () => {
  it('parses standard error objects and strings', () => {
    const err = new Error('Custom failure');
    const parsed = parseApiError(err);
    expect(parsed.message).toBe('Custom failure');
  });

  it('parses network failures', () => {
    const axiosNetworkErr = {
      isAxiosError: true,
      message: 'Network Error',
      response: undefined,
    };
    const parsed = parseApiError(axiosNetworkErr);
    expect(parsed.isNetworkError).toBe(true);
    expect(parsed.message).toContain('could not be reached');
  });
});

describe('Chart days', () => {
  it('puts quiet days back as zeros', () => {
    const points = [
      { date: '2026-03-01', submitted: 2, resolved: 0 },
      { date: '2026-03-04', submitted: 1, resolved: 3 },
    ];
    const days = fillDays(points, '2026-02-28', '2026-03-05');
    expect(days.map((d) => d.date)).toEqual([
      '2026-02-28', '2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05',
    ]);
    expect(days[2]).toEqual({ date: '2026-03-02', submitted: 0, resolved: 0 });
    expect(days[4]).toEqual(points[1]);
  });

  it('stays empty when there is nothing to show', () => {
    expect(fillDays([])).toEqual([]);
  });
});
