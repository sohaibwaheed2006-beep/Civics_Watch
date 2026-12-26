import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { EmergencyBanner } from '@/components/emergency/emergency-banner';
import { AdminEmergencyPage } from '@/features/admin/admin-emergency-page';
import { CitizenEmergencyPage } from '@/features/citizen/citizen-emergency-page';
import { WorkerEmergencyPage } from '@/features/worker/worker-emergency-page';
import { ToastProvider } from '@/hooks/use-toast';
import { telHref } from '@/lib/emergency';
import { afterSignIn, homePath, navFor } from '@/lib/navigation';
import { emergencyService } from '@/services/emergency-service';
import { User } from '@/types/auth';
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
    expect(homePath(doctor)).toBe('/worker/emergency');
    expect(navFor(doctor).map((item) => item.href)).toEqual(['/worker/emergency', '/worker/notifications', '/worker/profile']);
    expect(afterSignIn(doctor, null)).toBe('/worker/emergency');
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

describe('EmergencyBanner', () => {
  it('shows a running alert until it is hidden', async () => {
    user = citizen;
    now({ alerts: [alert()] });
    open(<EmergencyBanner />, '/citizen/dashboard');
    expect(await screen.findByText('Flood warning: Punjab')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /what to do/i })).toHaveAttribute('href', '/citizen/emergency');
    await userEvent.click(screen.getByRole('button', { name: /^hide/i }));
    expect(screen.queryByText('Flood warning: Punjab')).not.toBeInTheDocument();
  });

  it('says in the browser tab that a call waits for the hospital', async () => {
    user = doctor;
    now({ openCalls: 2 });
    const { unmount } = open(<EmergencyBanner />, '/worker/profile');
    expect(await screen.findByText('2 calls for help wait for your hospital.')).toBeInTheDocument();
    expect(document.title).toBe('(2) SOS waiting');
    unmount();
    expect(document.title).not.toContain('SOS');
  });

  it('tells a caller to phone when no hospital answered', async () => {
    user = citizen;
    now({ mySos: call({ escalatedAt: new Date().toISOString() }) });
    open(<EmergencyBanner />, '/citizen/dashboard');
    expect(await screen.findByText(/phone 1122 now/i)).toBeInTheDocument();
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

  it('shows who is helping, and the advice only once', async () => {
    now({
      mySos: call({ status: 'accepted', workerName: 'Dr. Kamran Yousaf' }),
      alerts: [alert({ message: 'High flood in the Ravi. Move to higher ground or a higher floor.' })],
    });
    open(<CitizenEmergencyPage />);
    expect(await screen.findByText('Hijaz Hospital is helping you.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /hold to send/i })).not.toBeInTheDocument();
    expect(screen.getAllByText(/move to higher ground/i)).toHaveLength(1);
    expect(screen.getByText(/do not walk, swim or drive/i)).toBeInTheDocument();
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
      practiceAllowed: false, answerMinutes: 5, sources: [], waiting: [], ...more,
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

  it('asks about an alert that waits, and sends it after a hold', async () => {
    status({ waiting: [adminAlert({ id: 5, announcedAt: null, heldBecause: 'The warning is marked as a test.' })] });
    const send = vi.spyOn(emergencyService, 'sendAlert').mockResolvedValue(adminAlert({ id: 5 }));
    open(<AdminEmergencyPage />);
    expect(await screen.findByText(/marked as a test/i)).toBeInTheDocument();
    await hold(/hold to (send|warn)/i);
    await waitFor(() => expect(send.mock.calls[0]?.[0]).toBe(5));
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
