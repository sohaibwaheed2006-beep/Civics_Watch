/** The emergency pages of all roles. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AxiosError, AxiosHeaders } from 'axios';
import { CallRing } from '@/components/emergency/call-ring';
import { Header } from '@/components/layout/header';
import { Sidebar } from '@/components/layout/sidebar';
import { AdminDashboard } from '@/features/admin/admin-dashboard';
import { AdminEmergencyPage } from '@/features/admin/admin-emergency-page';
import { CitizenDashboard } from '@/features/citizen/citizen-dashboard';
import { CitizenEmergencyPage } from '@/features/citizen/citizen-emergency-page';
import { WorkerDashboard } from '@/features/worker/worker-dashboard';
import { WorkerEmergencyPage } from '@/features/worker/worker-emergency-page';
import { ToastProvider } from '@/hooks/use-toast';
import { kindDetails, KINDS, telHref } from '@/lib/emergency';
import { homePath, navFor } from '@/lib/navigation';
import { analyticsService } from '@/services/analytics-service';
import { bonusService } from '@/services/bonus-service';
import { emergencyService } from '@/services/emergency-service';
import { notificationService } from '@/services/notification-service';
import { reportService } from '@/services/report-service';
import { User } from '@/types/auth';
import { Notification } from '@/types/notification';
import { Report } from '@/types/report';
import { AdminAlert, EmergencyAlert, EmergencyNow, EmergencyStatus, NearHospital, SosCall } from '@/types/emergency';

let user: User;
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => ({ user }) }));
// The map needs a real browser. A tap on it is a button here.
vi.mock('@/components/maps/hospital-map', () => ({
  HospitalMap: ({ onPick }: { onPick?: (lat: number, lng: number) => void }) => (
    <button type="button" onClick={() => onPick?.(31.52, 74.35)}>Tap the map</button>
  ),
}));

const person = (more: Partial<User>): User => ({
  id: '1', email: 'someone@example.com', fullName: 'Ahmed Khan', role: 'citizen', phone: '+92 300 0000000',
  isActive: true, createdAt: '2026-12-01T00:00:00Z', ...more,
});
const citizen = person({});
const doctor = person({ role: 'worker', fullName: 'Dr. Kamran Yousaf', hospitalId: 7, hospitalName: 'Hijaz Hospital' });
const fieldWorker = person({ role: 'worker', departmentId: '2' });
const admin = person({ role: 'admin' });

const hospital = (more: Partial<NearHospital> = {}): NearHospital => ({
  id: 7, name: 'Hijaz Hospital', city: 'Lahore', address: null, phone: null,
  latitude: 31.51, longitude: 74.34, distanceKm: 1.4, answersHere: true, ...more,
});
const soon = () => new Date(Date.now() + 3600_000).toISOString();
const alert = (more: Partial<EmergencyAlert> = {}): EmergencyAlert => ({
  id: 3, kind: 'flood', title: 'Flood warning: Punjab', area: 'Punjab', message: 'High flood in the Ravi.',
  source: 'pmd', sourceUrl: null, magnitude: null, latitude: null, longitude: null,
  startedAt: new Date().toISOString(), announcedAt: new Date().toISOString(), expiresAt: soon(), endedAt: null, ...more,
});
const call = (more: Partial<SosCall> = {}): SosCall => ({
  id: 11, need: 'injured', peopleCount: 2, phone: '+92 300 0000000', note: 'Deewar gir gayi',
  latitude: 31.52, longitude: 74.35, urgency: 'critical', summary: 'A wall fell on two people.', status: 'sent',
  citizenName: 'Ahmed Khan', workerName: null, hospital: hospital(), createdAt: new Date().toISOString(),
  givenAt: new Date().toISOString(), passesOnAt: soon(), escalatedAt: null, acceptedAt: null, closedAt: null,
  events: [], ...more,
});
const page = <T,>(data: T[]) => ({ data, total: data.length, page: 1, limit: 50, totalPages: 1 });

const now = (more: Partial<EmergencyNow> = {}) =>
  vi.spyOn(emergencyService, 'now').mockResolvedValue({
    alerts: [], mySos: null, openCalls: 0, waitingAlerts: 0, answerMinutes: 5, ...more,
  });

function open(ui: React.ReactElement, path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

/** Press, wait out the hold, let go. */
async function hold(name: RegExp) {
  const button = await screen.findByRole('button', { name });
  fireEvent.pointerDown(button, { button: 0 });
  await new Promise((done) => setTimeout(done, 1500));
  fireEvent.pointerUp(button);
}

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(emergencyService, 'getAlerts').mockResolvedValue(page<EmergencyAlert>([]));
  vi.spyOn(emergencyService, 'getAdminAlerts').mockResolvedValue(page<AdminAlert>([]));
  vi.spyOn(emergencyService, 'getCalls').mockResolvedValue(page<SosCall>([]));
});
afterEach(() => vi.restoreAllMocks());

describe('who sees what', () => {
  it('hospital staff get the SOS desk and no repair work', () => {
    expect(homePath(doctor)).toBe('/worker/dashboard');
    expect(navFor(doctor).map((item) => item.href)).toEqual([
      '/worker/dashboard', '/worker/emergency', '/worker/notifications', '/worker/profile',
    ]);
  });

  it('everybody else keeps their pages and gets an emergency entry', () => {
    expect(homePath(citizen)).toBe('/citizen/dashboard');
    for (const someone of [citizen, fieldWorker, admin]) {
      expect(navFor(someone).filter((item) => item.isEmergency).map((item) => item.href)).toEqual([`/${someone.role}/emergency`]);
    }
  });

  it('dials the first number only', () => {
    expect(telHref('042-3666 1216; 0300 1234567')).toBe('tel:04236661216');
    expect(telHref('+92 (42) 3666 1216')).toBe('tel:+924236661216');
  });
});

describe('demo accounts', () => {
  const stranger = person({ email: 'ahmed@city.gov.pk' });

  it('warns testers that no real hospital gets their SOS', async () => {
    now();
    for (const someone of [citizen, stranger]) {
      user = someone;
      const { unmount } = open(<CitizenEmergencyPage />);
      await screen.findByText('What happened?');
      expect(screen.queryAllByText(/no real hospital gets this sos/i)).toHaveLength(someone === citizen ? 1 : 0);
      unmount();
    }
  });

  it('offers to change between them only to somebody who uses one', async () => {
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValue([]);
    for (const someone of [citizen, stranger]) {
      user = someone;
      const { unmount } = open(<Header onToggleSidebar={vi.fn()} onOpenMobileMenu={vi.fn()} />);
      await userEvent.click(screen.getByRole('button', { name: /account menu/i }));
      expect(await screen.findByText('Sign Out')).toBeInTheDocument();
      expect(screen.queryAllByRole('group', { name: /switch account/i })).toHaveLength(someone === citizen ? 1 : 0);
      unmount();
    }
  });
});

describe('outside the emergency section', () => {
  it('the hospital hears a call and sees it in the browser tab', async () => {
    user = doctor;
    now({ openCalls: 2 });
    const { container, unmount } = open(<CallRing />, '/worker/profile');
    await waitFor(() => expect(document.title).toBe('(2) SOS waiting'));
    expect(container.querySelector('[role=alert]')).toBeNull();
    unmount();
    expect(document.title).not.toContain('SOS');
  });

  it('nothing rings for anybody else', async () => {
    user = admin;
    const asked = now({ openCalls: 2 });
    open(<CallRing />, '/admin/dashboard');
    await waitFor(() => expect(asked).toHaveBeenCalled());
    expect(document.title).not.toContain('SOS');
  });

  it('the citizen dashboard has the small SOS line and is about reports otherwise', async () => {
    user = citizen;
    now({ alerts: [alert()], mySos: call() });
    vi.spyOn(reportService, 'getReports').mockResolvedValue(page<Report>([]));
    const notice = (more: Partial<Notification>): Notification => ({
      id: '1', userId: '1', title: 'Flood warning: Punjab', message: 'High flood.', type: 'emergency_alert',
      isRead: false, createdAt: new Date().toISOString(), ...more,
    });
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValue([
      notice({}),
      notice({ id: '2', title: 'A hospital is helping you', type: 'sos' }),
      notice({ id: '3', title: 'Your report has been resolved', type: 'resolved', reportId: '48' }),
    ]);
    open(<CitizenDashboard />, '/citizen/dashboard');
    expect(await screen.findByText('Your report has been resolved')).toBeInTheDocument();
    expect(screen.queryByText(/flood warning|a hospital is helping|emergency|1122/i)).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(document.querySelectorAll('a[href*="emergency"]')).toHaveLength(1);
  });

  it('the hospital dashboard says how many calls wait, and shows none of them', async () => {
    user = doctor;
    now({ alerts: [alert()], openCalls: 2 });
    const jobs = vi.spyOn(reportService, 'getReports');
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValue([
      {
        id: '1', userId: '1', title: 'Somebody needs help', message: 'Two people injured.', type: 'sos',
        isRead: false, createdAt: new Date().toISOString(),
      },
      {
        id: '2', userId: '1', title: 'Meeting on Sunday', message: 'At nine.', type: 'announcement',
        isRead: false, createdAt: new Date().toISOString(),
      },
    ]);
    open(<WorkerDashboard />, '/worker/dashboard');
    expect(screen.getByRole('heading', { level: 1, name: /welcome, dr. kamran yousaf/i })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'SOS 2 calls are waiting for your answer' })).toBeInTheDocument();
    expect(await screen.findByText('Meeting on Sunday')).toBeInTheDocument();
    expect(screen.queryByText(/flood warning|somebody needs help|1122/i)).not.toBeInTheDocument();
    expect(document.querySelectorAll('a[href*="emergency"]')).toHaveLength(1);
    expect(jobs).not.toHaveBeenCalled();
  });

  it.each([
    ['citizen', citizen, <CitizenDashboard />],
    ['field worker', fieldWorker, <WorkerDashboard />],
    ['hospital', doctor, <WorkerDashboard />],
    ['administrator', admin, <AdminDashboard />],
  ])('the small SOS line takes the %s to the section, also while the rest loads', async (_who, someone, dashboard) => {
    user = someone;
    const loading = () => new Promise<never>(() => undefined);
    vi.spyOn(reportService, 'getReports').mockImplementation(loading);
    vi.spyOn(reportService, 'countReports').mockImplementation(loading);
    vi.spyOn(notificationService, 'getNotifications').mockImplementation(loading);
    vi.spyOn(analyticsService, 'getAnalyticsSummary').mockImplementation(loading);
    vi.spyOn(bonusService, 'leaderboard').mockImplementation(loading);
    vi.spyOn(bonusService, 'listRecent').mockImplementation(loading);
    open(
      <Routes>
        <Route path={`/${someone.role}/dashboard`} element={dashboard} />
        <Route path={`/${someone.role}/emergency`} element={<p>The section</p>} />
      </Routes>,
      `/${someone.role}/dashboard`
    );
    await userEvent.click(screen.getByRole('link', { name: /^sos/i }));
    expect(screen.getByText('The section')).toBeInTheDocument();
  });

  it.each([
    ['citizen', citizen, { alerts: [alert()], mySos: call() }, '2'],
    ['field worker', fieldWorker, { alerts: [alert()] }, '1'],
    ['administrator', admin, { waitingAlerts: 1, openCalls: 2 }, '3'],
  ])('the menu shows the %s that something is there', async (_who, someone, state, number) => {
    user = someone;
    now(state);
    open(<Sidebar />, `/${someone.role}/dashboard`);
    const entry = screen.getByRole('link', { name: /^emergency/i });
    expect(await within(entry).findByText(number)).toBeInTheDocument();
  });
});

describe('CitizenEmergencyPage', () => {
  beforeEach(() => {
    user = citizen;
    vi.spyOn(emergencyService, 'getNearbyHospitals').mockResolvedValue([
      hospital(),
      ...[2, 3, 4, 5, 6, 8].map((id) => hospital({ id, name: `Clinic ${id}`, answersHere: false, phone: '042-111' })),
      hospital({ id: 9, name: 'Far Hospital', distanceKm: 9 }),
    ]);
  });

  it('sends nothing until it knows what happened and where', async () => {
    now();
    const send = vi.spyOn(emergencyService, 'sendSos');
    open(<CitizenEmergencyPage />);
    await hold(/hold to send the sos/i);
    expect(await screen.findByText('Choose what happened')).toBeInTheDocument();
    expect(screen.getByText('Show where you are')).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it('sends the SOS after a full hold', async () => {
    now();
    const send = vi.spyOn(emergencyService, 'sendSos').mockResolvedValue(call());
    open(<CitizenEmergencyPage />);
    await userEvent.click(await screen.findByRole('radio', { name: /injured/i }));
    await userEvent.click(screen.getByRole('button', { name: /one person more/i }));
    await userEvent.type(screen.getByLabelText(/what should the hospital know/i), 'Deewar gir gayi');
    await userEvent.click(screen.getByRole('button', { name: /tap the map/i }));
    expect(await screen.findByText(/the nearest hospital that answers here is/i)).toHaveTextContent('Hijaz Hospital, 1.4 km');
    await hold(/hold to send the sos/i);
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith({
        need: 'injured', peopleCount: 2, phone: '+92 300 0000000', note: 'Deewar gir gayi',
        latitude: 31.52, longitude: 74.35, hospitalId: undefined,
      })
    );
  });

  it('says plainly that an SOS did not go out', async () => {
    now();
    vi.spyOn(emergencyService, 'sendSos').mockRejectedValue(new Error('Network Error'));
    open(<CitizenEmergencyPage />);
    await userEvent.click(await screen.findByRole('radio', { name: /trapped/i }));
    await userEvent.click(screen.getByRole('button', { name: /tap the map/i }));
    await hold(/hold to send the sos/i);
    expect(await screen.findByText(/your sos was not sent. phone 1122 now/i)).toBeInTheDocument();
  });

  it('keeps the list short, but never hides a hospital that answers', async () => {
    now();
    open(<CitizenEmergencyPage />);
    await userEvent.click(await screen.findByRole('button', { name: /tap the map/i }));
    expect(await screen.findByText('Far Hospital')).toBeInTheDocument();
    expect(screen.queryByText('Clinic 8')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /show 1 more/i }));
    expect(screen.getByText('Clinic 8')).toBeInTheDocument();
  });

  it('shows who is helping, all precautions and the numbers', async () => {
    now({
      mySos: call({ status: 'accepted', workerName: 'Dr. Kamran Yousaf' }),
      alerts: [alert({ kind: 'heatwave', title: 'Heatwave warning: Sindh' })],
    });
    open(<CitizenEmergencyPage />);
    expect(await screen.findByText('Hijaz Hospital is helping you.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /hold to send/i })).not.toBeInTheDocument();
    const card = within(screen.getByRole('article'));
    for (const line of kindDetails('heatwave').precautions) expect(card.getByText(line)).toBeInTheDocument();
    for (const number of ['1122', '115', '15']) {
      expect(screen.getByRole('link', { name: new RegExp(`^call ${number} `, 'i') })).toHaveAttribute('href', `tel:${number}`);
    }
  });

  it('has the precautions for every disaster, also when nothing happens', async () => {
    now();
    open(<CitizenEmergencyPage />);
    for (const kind of KINDS) {
      const { label, precautions } = kindDetails(kind);
      await userEvent.click(await screen.findByRole('button', { name: label }));
      expect(screen.getByText(precautions[0])).toBeInTheDocument();
    }
  });
});

describe('WorkerEmergencyPage', () => {
  it('lets hospital staff answer a call', async () => {
    user = doctor;
    now({ openCalls: 1, alerts: [alert()] });
    vi.spyOn(emergencyService, 'getCalls').mockResolvedValue(page([call()]));
    const accept = vi.spyOn(emergencyService, 'acceptCall').mockResolvedValue(call({ status: 'accepted' }));
    open(<WorkerEmergencyPage />);
    expect(await screen.findByRole('heading', { name: 'SOS Desk' })).toBeInTheDocument();
    expect((await screen.findAllByText('A wall fell on two people.')).length).toBeGreaterThan(0);
    // The alert is one line here, so it brings the numbers along.
    expect(screen.getByText('Rescue').closest('a')).toHaveAttribute('href', 'tel:1122');
    expect(screen.getByRole('link', { name: /call \+92 300 0000000/i })).toHaveAttribute('href', 'tel:+923000000000');
    await userEvent.click(screen.getByRole('button', { name: /we will help/i }));
    await waitFor(() => expect(accept).toHaveBeenCalledWith(11));
  });

  it('shows other workers the alerts and no calls', async () => {
    user = fieldWorker;
    now({ alerts: [alert()] });
    const calls = vi.spyOn(emergencyService, 'getCalls');
    open(<WorkerEmergencyPage />);
    expect(await screen.findByText('Flood warning: Punjab')).toBeInTheDocument();
    expect(screen.queryByText('SOS Desk')).not.toBeInTheDocument();
    expect(calls).not.toHaveBeenCalled();
  });
});

describe('AdminEmergencyPage', () => {
  const adminAlert = (more: Partial<AdminAlert> = {}): AdminAlert => ({
    ...alert(), writtenByAi: true, heldBecause: null, emailStatus: 'done', emailTotal: 16, emailSent: 16,
    emailFailed: 0, emailNextAt: null, emailProblem: null, ...more,
  });
  const status = (more: Partial<EmergencyStatus> = {}) =>
    vi.spyOn(emergencyService, 'getStatus').mockResolvedValue({
      autoAlerts: true, isWatching: true, emailsReady: true, emailAccounts: 16, hospitals: 1706, connectedHospitals: 2,
      practiceAllowed: false, needsOwnPassword: false, answerMinutes: 5, sources: [], waiting: [], ...more,
    });

  beforeEach(() => {
    user = admin;
    now();
  });

  it('runs by itself and offers practice only on a test database', async () => {
    status();
    open(<AdminEmergencyPage />);
    expect(await screen.findByRole('switch', { name: /alerts go out by themselves/i })).toBeChecked();
    expect(screen.queryByText(/pretend there is/i)).not.toBeInTheDocument();
  });

  it('can practise every disaster', async () => {
    status({ practiceAllowed: true });
    const practice = vi.spyOn(emergencyService, 'practice').mockResolvedValue(null);
    open(<AdminEmergencyPage />);
    const card = within(await screen.findByRole('group', { name: 'Practice' }));
    for (const kind of KINDS) expect(card.getByRole('button', { name: kindDetails(kind).label })).toBeInTheDocument();
    await userEvent.click(card.getByRole('button', { name: 'Landslide' }));
    await waitFor(() => expect(practice.mock.calls[0]?.[0]).toBe('landslide'));
  });

  it('asks about an alert that waits, and sends it after a hold', async () => {
    status({ waiting: [adminAlert({ id: 5, announcedAt: null, heldBecause: 'The warning is marked as a test.' })] });
    const send = vi.spyOn(emergencyService, 'sendAlert').mockResolvedValue(adminAlert({ id: 5 }));
    open(<AdminEmergencyPage />);
    expect(await screen.findByText(/marked as a test/i)).toBeInTheDocument();
    await hold(/hold to (send|warn)/i);
    await waitFor(() => expect(send.mock.calls[0]?.[0]).toBe(5));
  });

  it('tells the demo administrator what is closed to everybody', async () => {
    status({ needsOwnPassword: true });
    open(<AdminEmergencyPage />, '/admin/emergency?tab=sos');
    expect(await screen.findByText('You are the demo administrator')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /change my password/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /warn everybody by hand/i })).toBeDisabled();
    expect(screen.getByRole('switch', { name: /alerts go out by themselves/i })).toBeDisabled();
    expect(await screen.findByText('Nobody is waiting for help')).toBeInTheDocument();
  });

  it('shows the demo administrator a running alert without a way to end it', async () => {
    status({ needsOwnPassword: true });
    vi.spyOn(emergencyService, 'getAdminAlerts').mockResolvedValue(page([adminAlert()]));
    open(<AdminEmergencyPage />, '/admin/emergency?tab=alerts');
    expect(await screen.findByRole('button', { name: /hold to end the alert/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /correct it/i })).toBeDisabled();
  });

  it('says why it is locked while the example password is in use', async () => {
    user = person({ role: 'admin', email: 'boss@city.gov.pk' });
    status({ needsOwnPassword: true });
    vi.spyOn(emergencyService, 'getCalls').mockRejectedValue(
      new AxiosError('Forbidden', undefined, undefined, null, {
        status: 403, statusText: '', headers: {}, config: { headers: new AxiosHeaders() },
        data: { error: { code: 'forbidden', message: 'Your account still has the example password.', details: [] } },
      })
    );
    open(<AdminEmergencyPage />, '/admin/emergency?tab=sos');
    expect(await screen.findByRole('link', { name: /change my password/i })).toHaveAttribute('href', '/admin/settings');
    expect(screen.getByRole('button', { name: /warn everybody by hand/i })).toBeDisabled();
    expect(await screen.findByText('Your account still has the example password.')).toBeInTheDocument();
  });

  it('can end a running alert', async () => {
    status();
    vi.spyOn(emergencyService, 'getAdminAlerts').mockResolvedValue(page([adminAlert()]));
    const end = vi.spyOn(emergencyService, 'endAlert').mockResolvedValue(adminAlert());
    open(<AdminEmergencyPage />);
    const title = await screen.findByText('Flood warning: Punjab');
    expect(within(title.closest('main') ?? document.body).getByText(/16 of 16 emails sent/i)).toBeInTheDocument();
    await hold(/hold to end the alert/i);
    await waitFor(() => expect(end.mock.calls[0]?.[0]).toBe(3));
  });
});
