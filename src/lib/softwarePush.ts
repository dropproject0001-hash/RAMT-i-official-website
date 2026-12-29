export interface BrowserPushState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getBrowserPushState(): Promise<BrowserPushState> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return { supported: false, permission: 'unsupported', subscribed: false };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return {
      supported: true,
      permission: Notification.permission,
      subscribed: Boolean(sub),
    };
  } catch {
    return { supported: true, permission: Notification.permission, subscribed: false };
  }
}

export async function fetchVapidPublicConfig(): Promise<{ enabled: boolean; publicKey: string | null }> {
  try {
    const resp = await fetch('/api/software-updates/push/config');
    if (!resp.ok) return { enabled: false, publicKey: null };
    const data = (await resp.json()) as { enabled?: boolean; publicKey?: string | null };
    return {
      enabled: Boolean(data.enabled && data.publicKey),
      publicKey: data.publicKey || null,
    };
  } catch {
    return { enabled: false, publicKey: null };
  }
}

export async function subscribeBrowserPush(vapidPublicKey: string): Promise<{
  ok: boolean;
  endpoint?: string;
  p256dh?: string;
  auth?: string;
  error?: string;
}> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { ok: false, error: 'Browser push notifications are not supported on this device.' };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, error: 'Notification permission was denied.' };
  }

  let registration = await navigator.serviceWorker.getRegistration();
  if (!registration) {
    try {
      registration = await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
    } catch {
      return { ok: false, error: 'Could not register the notification service worker.' };
    }
  }
  await navigator.serviceWorker.ready;

  const existing = await registration.pushManager.getSubscription();
  const sub = existing || await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
  });

  const json = sub.toJSON();
  const endpoint = json.endpoint || '';
  const p256dh = json.keys?.p256dh || '';
  const auth = json.keys?.auth || '';
  if (!endpoint || !p256dh || !auth) {
    return { ok: false, error: 'Push subscription keys were incomplete.' };
  }
  return { ok: true, endpoint, p256dh, auth };
}

export async function unsubscribeBrowserPush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) await sub.unsubscribe();
  } catch {
    // Ignore unsubscribe errors
  }
}
