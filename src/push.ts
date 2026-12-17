import { get, http } from './api';

export const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window;

/** À appeler depuis un clic (obligatoire sur iPhone). */
export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Autorisation refusée');
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await get<{ key: string }>('/push/key');
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const sub = await reg.pushManager.getSubscription()
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  await http.post('/push/subscribe', { endpoint: sub.endpoint });
}
