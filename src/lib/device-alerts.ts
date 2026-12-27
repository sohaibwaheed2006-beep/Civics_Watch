import { apiClient } from './api-client';

/**
 * Pop-ups in this browser, also while CivicWatch is closed (Web Push).
 *
 * The browser gives out an address, the server sends to it, and public/sw.js
 * shows what arrives. Nothing here ever throws while signing in or out: pop-ups
 * must not stand in the way of that.
 */

export type DeviceState =
  | 'unsupported'
  /** iPhones and iPads only allow it from the home screen. */
  | 'install-first'
  /** The person said no, and only the browser's own settings can change that. */
  | 'blocked'
  | 'off'
  | 'on';

const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const isSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const subscription = async () =>
  isSupported() ? ((await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null) : null;

export async function readDeviceState(): Promise<DeviceState> {
  if (!isSupported()) return isAppleMobile() ? 'install-first' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && (await subscription()) ? 'on' : 'off';
}

const toBytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Tell the server that this browser shows the pop-ups of whoever is signed in. */
async function register(sub: PushSubscription): Promise<void> {
  const { endpoint, keys } = sub.toJSON();
  await apiClient.post('/devices/web', { endpoint, p256dh: keys?.p256dh, auth: keys?.auth });
}

const isMadeFor = (sub: PushSubscription, key: Uint8Array) => {
  const old = sub.options.applicationServerKey;
  return Boolean(old) && String(new Uint8Array(old!)) === String(key);
};

/** Must run from a click: browsers only ask the person then. */
export async function turnDeviceOn(): Promise<DeviceState> {
  if ((await Notification.requestPermission()) !== 'granted') return readDeviceState();
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  const key = toBytes((await apiClient.get<{ publicKey: string }>('/devices/web-key')).data.publicKey);
  let sub = await pushManager.getSubscription();
  if (sub && !isMadeFor(sub, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  await register(sub ?? (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })));
  return 'on';
}

export async function turnDeviceOff(): Promise<DeviceState> {
  const sub = await subscription();
  if (sub) {
    await apiClient.post('/devices/web/remove', { endpoint: sub.endpoint }).catch(() => undefined);
    // From here on the browser refuses whatever the server still sends.
    await sub.unsubscribe();
  }
  return 'off';
}

/** After signing in: the pop-ups of this browser belong to this account now. */
export async function claimDevice(): Promise<void> {
  try {
    const sub = await subscription();
    if (sub) await register(sub);
  } catch {
    // The next visit tries again.
  }
}

/** While signing out: no more pop-ups for this account, but the switch stays on for the next one. */
export async function leaveDevice(): Promise<void> {
  try {
    const sub = await subscription();
    if (sub) await apiClient.post('/devices/web/remove', { endpoint: sub.endpoint });
  } catch {
    // Signing out goes on.
  }
}
