/**
 * The admin's announcements: the form, the list, the pop-up message, and what
 * the server is asked.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { DeviceAlerts } from '@/components/device-alerts';
import { Header } from '@/components/layout/header';
import { ToastContainer } from '@/components/ui/toast';
import { AdminAnnouncementsPage } from '@/features/admin/admin-announcements-page';
import { NotificationsPage } from '@/features/notifications/notifications-page';
import { ToastProvider } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';
import { claimDevice, leaveDevice } from '@/lib/device-alerts';
import { navFor } from '@/lib/navigation';
import { announcementService } from '@/services/announcement-service';
import { notificationService } from '@/services/notification-service';
import { Announcement } from '@/types/announcement';
import { User } from '@/types/auth';
import { Notification } from '@/types/notification';

let user: User;
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => ({ user }) }));

const person = (more: Partial<User>): User => ({
  id: '1', email: 'someone@city.gov.pk', fullName: 'Ahmed Khan', role: 'citizen', isActive: true,
  createdAt: '2026-12-01T00:00:00Z', ...more,
});
const admin = person({ role: 'admin' });

const news = (more: Partial<Announcement> = {}): Announcement => ({
  id: 4, title: 'No water on Monday', message: 'From 9 AM to 2 PM.\n\nPlease store some.', audience: 'citizens',
  notified: 22, createdAt: new Date().toISOString(), withdrawnAt: null, emailStatus: 'off', emailTotal: 0,
  emailSent: 0, emailFailed: 0, emailNextAt: null, emailProblem: null, ...more,
});
const notice = (more: Partial<Notification> = {}): Notification => ({
  id: '10', userId: '1', title: 'No water on Monday', message: 'From 9 AM to 2 PM.\n\nPlease store some.',
  type: 'announcement', isRead: false, createdAt: new Date().toISOString(), ...more,
});

function open(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
        <ToastContainer />
      </ToastProvider>
    </QueryClientProvider>
  );
  return { ...view, client };
}

async function hold(name: RegExp) {
  const button = await screen.findByRole('button', { name });
  fireEvent.pointerDown(button, { button: 0 });
  await act(() => new Promise((done) => setTimeout(done, 1300)));
  fireEvent.pointerUp(button);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('AdminAnnouncementsPage', () => {
  const setup = (more = {}) =>
    vi.spyOn(announcementService, 'getSetup').mockResolvedValue({
      emailsReady: true,
      needsOwnPassword: false,
      audiences: [
        { audience: 'everyone', people: 30, emails: 16 },
        { audience: 'citizens', people: 22, emails: 12 },
        { audience: 'workers', people: 7, emails: 3 },
      ],
      ...more,
    });
  const sent = (...items: Announcement[]) =>
    vi.spyOn(announcementService, 'list').mockResolvedValue({ data: items, total: items.length, page: 1, limit: 5, totalPages: 1 });

  beforeEach(() => {
    user = admin;
  });

  it('is in the menu of administrators only', () => {
    expect(navFor(admin).map((item) => item.href)).toContain('/admin/announcements');
    for (const role of ['citizen', 'worker'] as const) {
      expect(navFor(person({ role })).map((item) => item.label)).not.toContain('Announcements');
    }
  });

  it('sends what was written to whom was chosen, after a hold', async () => {
    setup();
    sent();
    const send = vi.spyOn(announcementService, 'send').mockResolvedValue(news());
    open(<AdminAnnouncementsPage />);

    await userEvent.type(await screen.findByLabelText(/title/i), '  No water on Monday ');
    fireEvent.change(screen.getByLabelText(/^message/i), { target: { value: 'From 9 AM to 2 PM.' } });
    await userEvent.selectOptions(screen.getByLabelText(/who gets it/i), 'citizens');
    expect(screen.getByText(/goes to 12 email addresses/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: /also send it by email/i }));
    await hold(/hold to send to 22 people/i);

    await waitFor(() =>
      expect(send.mock.calls[0]?.[0]).toEqual({
        title: 'No water on Monday', message: 'From 9 AM to 2 PM.', audience: 'citizens', byEmail: true,
      })
    );
    expect(await screen.findByText('22 people got it in the app.')).toBeInTheDocument();
    expect(screen.getByLabelText(/title/i)).toHaveValue('');
  });

  it('keeps the text when it could not be sent', async () => {
    setup();
    sent();
    vi.spyOn(announcementService, 'send').mockRejectedValue(new Error('Network Error'));
    open(<AdminAnnouncementsPage />);
    await userEvent.type(await screen.findByLabelText(/title/i), 'Clean-up day');
    await userEvent.type(screen.getByLabelText(/^message/i), 'We meet at 9 AM.');
    await hold(/hold to send/i);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByLabelText(/title/i)).toHaveValue('Clean-up day');
  });

  it('says what is missing and sends nothing', async () => {
    setup({ emailsReady: false });
    sent();
    const send = vi.spyOn(announcementService, 'send');
    open(<AdminAnnouncementsPage />);
    await hold(/hold to send/i);
    expect(await screen.findByText('Write at least 3 letters')).toBeInTheDocument();
    expect(screen.getByText('Write at least 10 letters')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /also send it by email/i })).toBeDisabled();
    expect(send).not.toHaveBeenCalled();
  });

  it('is locked for the demo administrator', async () => {
    user = person({ role: 'admin', email: 'admin@example.com' });
    setup({ needsOwnPassword: true });
    sent(news());
    open(<AdminAnnouncementsPage />);
    expect(await screen.findByText('You are the demo administrator')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /hold to send/i })).toBeDisabled();
    expect(await screen.findByRole('button', { name: /hold to take it back/i })).toBeDisabled();
  });

  it('shows how far the emails are, and can take it back', async () => {
    setup();
    sent(
      news({ emailStatus: 'stopped', emailTotal: 12, emailSent: 5, emailProblem: 'The website answered 502.' }),
      news({ id: 3, title: 'Wrong day', withdrawnAt: new Date().toISOString() })
    );
    const back = vi.spyOn(announcementService, 'withdraw').mockResolvedValue(news());
    const resume = vi.spyOn(announcementService, 'resumeEmails').mockResolvedValue(news());
    open(<AdminAnnouncementsPage />);
    expect(await screen.findByText('5 of 12 emails sent')).toBeInTheDocument();
    expect(screen.getByText('Taken back')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /send the rest now/i }));
    await waitFor(() => expect(resume.mock.calls[0]?.[0]).toBe(4));
    await hold(/hold to take it back/i);
    await waitFor(() => expect(back.mock.calls[0]?.[0]).toBe(4));
  });
});

describe('an announcement that arrives', () => {
  it('is shown whole in the list, with nothing about disasters', async () => {
    user = person({});
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValue([notice()]);
    open(<NotificationsPage />);
    expect(await screen.findByText(/please store some/i)).toBeInTheDocument();
    expect(screen.queryByText(/what to do and who to call/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'No water on Monday' })).not.toBeInTheDocument();
  });

  it('says so at once while the site is open, but only once and not for old news', async () => {
    user = person({});
    const list = vi.spyOn(notificationService, 'getNotifications').mockResolvedValue([notice({ id: '9', title: 'Old news' })]);
    const { client } = open(<Header onToggleSidebar={vi.fn()} onOpenMobileMenu={vi.fn()} />);
    await screen.findByRole('button', { name: /notifications, 1 unread/i });
    expect(screen.queryByText('Old news')).not.toBeInTheDocument();

    list.mockResolvedValue([
      notice({ id: '12', title: 'Your report', type: 'status_changed' }),
      notice({ id: '11', title: 'Flood warning: Punjab', type: 'emergency_alert' }),
      notice(),
      notice({ id: '9', title: 'Old news' }),
    ]);
    for (let i = 0; i < 2; i++) await act(() => client.invalidateQueries({ queryKey: ['notifications'] }));
    expect(await screen.findAllByText('Flood warning: Punjab')).toHaveLength(1);
    expect(screen.getAllByText('No water on Monday')).toHaveLength(1);
    expect(screen.queryByText(/old news|your report/i)).not.toBeInTheDocument();
  });
});

describe('pop-ups on this device', () => {
  const KEY = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
  const address = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'p', auth: 'a' } };

  /** A browser that can show pop-ups. */
  function browser({ permission = 'default', answer = 'granted', isOn = false } = {}) {
    let current: object | null = null;
    const sub = {
      ...address,
      options: { applicationServerKey: null },
      toJSON: () => address,
      unsubscribe: vi.fn(async () => { current = null; }),
    };
    if (isOn) current = sub;
    const pushManager = {
      getSubscription: async () => current,
      subscribe: vi.fn(async () => (current = sub)),
    };
    const registration = { pushManager };
    const state = { permission, requestPermission: vi.fn(async () => (state.permission = answer)) };
    vi.stubGlobal('Notification', state);
    vi.stubGlobal('PushManager', class {});
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register: vi.fn(), ready: Promise.resolve(registration), getRegistration: async () => registration },
    });
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { publicKey: KEY } });
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {} });
    return { post, sub, pushManager };
  }
  afterEach(() => {
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });
  const toggle = () => screen.findByRole('switch', { name: 'Pop-ups on this device' });

  it('asks for permission, then gives the address to the server', async () => {
    const { post, pushManager } = browser();
    open(<DeviceAlerts />);
    await userEvent.click(await toggle());
    await waitFor(async () => expect(await toggle()).toBeChecked());
    expect(post).toHaveBeenCalledWith('/devices/web', { endpoint: address.endpoint, p256dh: 'p', auth: 'a' });
    const [{ applicationServerKey, userVisibleOnly }] = pushManager.subscribe.mock.calls[0] as unknown as [PushSubscriptionOptionsInit];
    expect(userVisibleOnly).toBe(true);
    expect(applicationServerKey).toHaveLength(65);
  });

  it('explains what to do when the person said no', async () => {
    const { post } = browser({ answer: 'denied' });
    open(<DeviceAlerts />);
    await userEvent.click(await toggle());
    expect(await screen.findByText(/this browser blocks notifications/i)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('can be switched off again', async () => {
    const { post, sub } = browser({ permission: 'granted', isOn: true });
    open(<DeviceAlerts />);
    await userEvent.click(await toggle());
    await waitFor(async () => expect(await toggle()).not.toBeChecked());
    expect(sub.unsubscribe).toHaveBeenCalled();
    expect(post).toHaveBeenCalledWith('/devices/web/remove', { endpoint: address.endpoint });
  });

  it('is only offered on the emergency pages while it is off', async () => {
    browser({ permission: 'granted', isOn: true });
    const { client } = open(<DeviceAlerts onlyWhileOff />);
    await waitFor(() => expect(client.getQueryData(['device-alerts'])).toBe('on'));
    expect(screen.queryByText('Pop-ups on this device')).not.toBeInTheDocument();
  });

  it('says plainly when a browser cannot do it, and tells iPhones how', async () => {
    const { unmount } = open(<DeviceAlerts />);
    expect(await screen.findByText(/cannot show pop-ups/i)).toBeInTheDocument();
    unmount();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    open(<DeviceAlerts />);
    expect(await screen.findByText(/add to home screen/i)).toBeInTheDocument();
  });

  it('follows whoever signs in, and never stands in the way', async () => {
    const { post, sub } = browser({ permission: 'granted', isOn: true });
    await claimDevice();
    expect(post).toHaveBeenLastCalledWith('/devices/web', expect.objectContaining({ endpoint: address.endpoint }));
    await leaveDevice();
    expect(post).toHaveBeenLastCalledWith('/devices/web/remove', { endpoint: address.endpoint });
    expect(sub.unsubscribe).not.toHaveBeenCalled();
    post.mockRejectedValue(new Error('Network Error'));
    await expect(Promise.all([claimDevice(), leaveDevice()])).resolves.toBeDefined();
  });
});

describe('the worker behind the pop-ups (public/sw.js)', () => {
  /** Runs the file with a stand-in browser and hands back its listeners. */
  function start(tabs: object[] = []) {
    const on: Record<string, (event: object) => void> = {};
    const self = {
      addEventListener: (name: string, listener: (event: object) => void) => { on[name] = listener; },
      registration: { showNotification: vi.fn().mockResolvedValue(undefined) },
      clients: { matchAll: vi.fn().mockResolvedValue(tabs), openWindow: vi.fn() },
      location: { origin: 'https://civic.test' },
    };
    new Function('self', readFileSync('public/sw.js', 'utf8'))(self);
    const send = async (name: string, event: object) => {
      let work: Promise<unknown> = Promise.resolve();
      on[name]({ ...event, waitUntil: (promise: Promise<unknown>) => { work = promise; } });
      await work;
    };
    return { self, send };
  }

  it('shows what the server sent, and something even if that is unreadable', async () => {
    const { self, send } = start();
    await send('push', { data: { json: () => ({ id: 7, title: 'Flood warning', body: 'Move now.', is_urgent: true, url: '/citizen/emergency' }) } });
    expect(self.registration.showNotification).toHaveBeenLastCalledWith(
      'Flood warning',
      expect.objectContaining({ body: 'Move now.', tag: 'civicwatch-7', requireInteraction: true, data: { url: '/citizen/emergency' } })
    );
    await send('push', { data: null });
    expect(self.registration.showNotification).toHaveBeenLastCalledWith('CivicWatch', expect.anything());
  });

  it('a click opens the page, in the open tab if there is one', async () => {
    const click = { notification: { close: vi.fn(), data: { url: '/citizen/emergency' } } };
    const page = 'https://civic.test/citizen/emergency';
    const closed = start();
    await closed.send('notificationclick', click);
    expect(closed.self.clients.openWindow).toHaveBeenCalledWith(page);

    const tab = { focus: vi.fn(), navigate: vi.fn().mockResolvedValue(null) };
    const opened = start([tab]);
    await opened.send('notificationclick', click);
    expect(tab.navigate).toHaveBeenCalledWith(page);
    expect(opened.self.clients.openWindow).not.toHaveBeenCalled();
  });
});
