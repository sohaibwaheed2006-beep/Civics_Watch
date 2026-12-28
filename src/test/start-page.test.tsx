/** Everybody starts on the dashboard: after signing in, and on opening the site. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AppProviders } from '@/app/providers';
import { AppRouter } from '@/app/router';
import { authStorage } from '@/lib/api-client';
import { queryClient } from '@/lib/query-client';
import { analyticsService } from '@/services/analytics-service';
import { authService } from '@/services/auth-service';
import { bonusService } from '@/services/bonus-service';
import { emergencyService } from '@/services/emergency-service';
import { notificationService } from '@/services/notification-service';
import { reportService } from '@/services/report-service';
import { User } from '@/types/auth';

const person = (more: Partial<User>): User => ({
  id: '1', email: 'someone@example.com', fullName: 'Ahmed Khan', role: 'citizen', isActive: true,
  createdAt: '2026-12-01T00:00:00Z', ...more,
});
const PEOPLE: [string, User, string][] = [
  ['citizen', person({}), '/citizen/map'],
  ['field worker', person({ role: 'worker', departmentId: '2' }), '/worker/assignments'],
  ['hospital', person({ role: 'worker', hospitalId: 7, hospitalName: 'Hijaz Hospital' }), '/worker/emergency'],
  ['administrator', person({ role: 'admin' }), '/admin/users'],
];

const Where = () => <output>{useLocation().pathname}</output>;
const isAt = (path: string) =>
  waitFor(() => expect(document.querySelector('output')).toHaveTextContent(new RegExp(`^${path}$`)), { timeout: 5000 });

const open = (path: string) =>
  render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <AppRouter />
        <Where />
      </MemoryRouter>
    </AppProviders>
  );

beforeEach(() => {
  localStorage.clear();
  queryClient.clear();
  const loading = () => new Promise<never>(() => undefined);
  vi.spyOn(reportService, 'getReports').mockImplementation(loading);
  vi.spyOn(reportService, 'countReports').mockImplementation(loading);
  vi.spyOn(notificationService, 'getNotifications').mockImplementation(loading);
  vi.spyOn(analyticsService, 'getAnalyticsSummary').mockImplementation(loading);
  vi.spyOn(bonusService, 'leaderboard').mockImplementation(loading);
  vi.spyOn(bonusService, 'listRecent').mockImplementation(loading);
  vi.spyOn(emergencyService, 'now').mockImplementation(loading);
});
afterEach(() => vi.restoreAllMocks());

describe('the start page', () => {
  it.each(PEOPLE)('the %s lands on the dashboard, whichever page asked for the sign-in', async (_who, user, page) => {
    vi.spyOn(authService, 'login').mockResolvedValue({ accessToken: 'key', tokenType: 'bearer', user });
    open(page);
    await userEvent.type(await screen.findByLabelText(/email/i, {}, { timeout: 5000 }), user.email);
    await userEvent.type(screen.getByLabelText(/^password/i), 'Password123!');
    await userEvent.click(screen.getByRole('button', { name: /^sign in/i }));
    await isAt(`/${user.role}/dashboard`);
  });

  it.each(PEOPLE)('the %s who is still signed in opens the site on the dashboard', async (_who, user) => {
    authStorage.setToken('key');
    authStorage.setUser(user);
    vi.spyOn(authService, 'fetchCurrentUser').mockResolvedValue(user);
    open('/');
    await isAt(`/${user.role}/dashboard`);
    expect(await screen.findByRole('heading', { level: 1, name: /ahmed khan|dashboard|overview/i }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('a link to a page still opens that page', async () => {
    const user = PEOPLE[2][1];
    authStorage.setToken('key');
    authStorage.setUser(user);
    vi.spyOn(authService, 'fetchCurrentUser').mockResolvedValue(user);
    open('/worker/notifications');
    expect(await screen.findByRole('heading', { level: 1, name: /notifications/i }, { timeout: 5000 })).toBeInTheDocument();
    await isAt('/worker/notifications');
  });
});
