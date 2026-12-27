/**
 * The report service: what it sends to the server, and how it turns the
 * server's answers into what the pages use. Only the network is replaced, so
 * the API client (sign-in token, names in snake_case) is tested along with it.
 */
import { InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, authStorage } from '@/lib/api-client';
import { departmentService } from '@/services/department-service';
import { reportService } from '@/services/report-service';

/** One report in the server's own words. */
const serverReport = {
  id: 7,
  title: 'Broken bench in the park',
  category: 'garbage',
  status: 'submitted',
  priority: 'medium',
  location_text: 'Canal Road, Lahore',
  vote_count: 3,
  deadline_at: '2026-12-30T09:00:00Z',
};
const pageOf = (...items: unknown[]) => ({
  items,
  meta: { page: 1, page_size: 5, total_items: 12, total_pages: 3, has_next: true, has_previous: false },
});

let requests: InternalAxiosRequestConfig[];
/** What the pretend server answers, by "METHOD /path". Anything else is a 500. */
let answers: Record<string, unknown>;
const realAdapter = apiClient.defaults.adapter;

beforeEach(() => {
  localStorage.clear();
  requests = [];
  answers = {};
  apiClient.defaults.adapter = async (config) => {
    requests.push(config);
    const key = `${config.method?.toUpperCase()} ${config.url}`;
    const response = { data: answers[key], status: 200, statusText: 'OK', headers: {}, config };
    if (key in answers) return response;
    throw Object.assign(new Error('server error'), { config, response: { ...response, status: 500 } });
  };
});

afterEach(() => {
  apiClient.defaults.adapter = realAdapter;
  vi.restoreAllMocks();
});

describe('Report service', () => {
  it('reads a page of reports in the words the pages use', async () => {
    answers['GET /reports'] = pageOf(serverReport);
    const page = await reportService.getReports({ limit: 5 });
    expect(page).toMatchObject({ total: 12, page: 1, limit: 5, totalPages: 3 });
    expect(page.data[0]).toMatchObject({
      category: 'garbage_waste', address: 'Canal Road, Lahore', upvotesCount: 3,
      deadline: '2026-12-30T09:00:00Z', photos: [],
    });
  });

  it('sends only the filters that are set, by the names the server knows', async () => {
    answers['GET /reports'] = pageOf();
    await reportService.getReports({ category: 'garbage_waste', status: 'waiting', priority: 'all', search: '  ' });
    expect(requests[0].params).toEqual({
      page: 1, page_size: 10, category: 'garbage', status: ['submitted', 'under_review', 'reopened'],
    });
  });

  it('creates a report, then uploads its photos, and counts the ones that failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    authStorage.setToken('my-token');
    answers['POST /reports'] = serverReport;
    const { report, failedPhotos } = await reportService.createReport({
      title: 'Broken bench', description: 'Splintered.', category: 'public_property',
      latitude: 31.5, longitude: 74.3, address: 'Canal Road', photos: [new File(['x'], 'bench.jpg')],
    });
    expect(JSON.parse(requests[0].data)).toEqual({
      title: 'Broken bench', description: 'Splintered.', category: 'public_property',
      latitude: 31.5, longitude: 74.3, location_text: 'Canal Road',
    });
    expect(requests[0].headers.Authorization).toBe('Bearer my-token');
    expect(requests[1].url).toBe('/reports/7/photos');
    expect(requests[1].data).toBeInstanceOf(FormData);
    // The upload was not answered: the report stays, and the page can say so.
    expect(report.id).toBe(7);
    expect(failedPhotos).toBe(1);
  });

  it('shows a report also when its photos or votes cannot be loaded', async () => {
    answers['GET /reports/7'] = serverReport;
    answers['GET /reports/7/votes'] = { count: 4, voted: true };
    const report = await reportService.getReportById('7');
    expect(report).toMatchObject({ photos: [], upvotesCount: 4, hasUpvoted: true });
  });

  it('changes a status with a note', async () => {
    answers['POST /reports/7/status'] = { ...serverReport, status: 'resolved' };
    const updated = await reportService.updateReportStatus('7', { status: 'resolved', note: 'Repaired.' });
    expect(JSON.parse(requests[0].data)).toEqual({ status: 'resolved', note: 'Repaired.' });
    expect(updated).toMatchObject({ status: 'resolved', category: 'garbage_waste' });
  });

  it('gives a report to a worker with the field names the server wants', async () => {
    answers['POST /reports/7/assign'] = { ...serverReport, status: 'assigned' };
    await reportService.assignReport('7', { workerId: '12', note: 'Bring a ladder' });
    expect(JSON.parse(requests[0].data)).toEqual({ worker_id: '12', notes: 'Bring a ladder' });
  });

  it('adds or takes back a vote', async () => {
    answers['POST /reports/7/upvote'] = { report_id: 7, count: 4, voted: true };
    expect(await reportService.toggleUpvote('7')).toEqual({ upvotesCount: 4, hasUpvoted: true });
  });

  it('passes a failure on, and never shows made-up data instead', async () => {
    await expect(reportService.getReports()).rejects.toThrow('server error');
    await expect(departmentService.getDepartments()).rejects.toThrow('server error');
  });
});

describe('Department service', () => {
  it('creates a department and lists them all as a plain list', async () => {
    const traffic = { id: 4, name: 'Traffic Signals', default_sla_hours: 12 };
    answers['POST /departments'] = traffic;
    answers['GET /departments'] = pageOf(traffic);
    const created = await departmentService.createDepartment({
      name: 'Traffic Signals', description: 'Signals and timers.', defaultSlaHours: 12,
    });
    expect(JSON.parse(requests[0].data)).toMatchObject({ default_sla_hours: 12 });
    expect(created).toMatchObject({ id: 4, defaultSlaHours: 12 });
    expect(await departmentService.getDepartments()).toEqual([{ id: 4, name: 'Traffic Signals', defaultSlaHours: 12 }]);
  });
});
