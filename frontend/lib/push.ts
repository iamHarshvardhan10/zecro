import { api } from "@/lib/api";

// Browser side of Web Push: whether this browser can do it, turning it on and off here.
// The service worker is public/sw.js.

const OFF_KEY = "zecroo.notifications.off"; // turned off in this browser, though the permission is still there

export type PushSupport =
  | "ok"
  /** iPhone / iPad in a browser tab: Apple only allows it for apps on the Home Screen. */
  | "ios-install"
  /** On the Home Screen, but older than iOS 16.4. */
  | "ios-update"
  | "unsupported";

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPads say they're Macs

const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "ok";
  if (isIos()) return isInstalled() ? "ios-update" : "ios-install";
  return "unsupported";
}

export const isTurnedOffHere = () => localStorage.getItem(OFF_KEY) === "1";
export const setTurnedOffHere = (off: boolean) => (off ? localStorage.setItem(OFF_KEY, "1") : localStorage.removeItem(OFF_KEY));

const keyBytes = (base64Url: string) => {
  const raw = atob(base64Url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false;
  const bytes = new Uint8Array(a);
  return bytes.length === b.length && bytes.every((v, i) => v === b[i]);
};

export const registerWorker = () => navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });

/** Subscribes this browser (permission must already be granted) and tells the server whose it is. */
export async function subscribeDevice(publicKey: string) {
  await registerWorker();
  const { pushManager } = await navigator.serviceWorker.ready;
  const key = keyBytes(publicKey);
  let subscription = await pushManager.getSubscription();
  // The server's keys changed: the old subscription can't be used any more.
  if (subscription && !sameKey(subscription.options.applicationServerKey, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  await api.subscribePush({ endpoint: endpoint!, keys: { p256dh: keys!.p256dh, auth: keys!.auth } });
}

/** Stops notifications in this browser. Used on sign-out too, so the next person doesn't get yours. */
export async function unsubscribeDevice() {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  await api.unsubscribePush(subscription.endpoint).catch(() => {}); // already signed out: the server drops it on the next send
  await subscription.unsubscribe();
}
