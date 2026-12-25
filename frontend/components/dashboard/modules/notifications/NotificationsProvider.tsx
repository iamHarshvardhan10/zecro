"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { api } from "@/lib/api";
import { isTurnedOffHere, pushSupport, registerWorker, setTurnedOffHere, subscribeDevice, unsubscribeDevice, type PushSupport } from "@/lib/push";
import type { AppNotification, NotificationKind, NotificationSettings } from "@/types/notifications";

import { useConnect, useConnectEvents } from "../connect/ConnectProvider";

// The bell menu's list, and notifications in this browser. New ones arrive over Connect's live
// stream; popups come from the server through the service worker, so they also work with Zecroo
// closed. If only the live part works here (no push), the open tab shows the popup itself.

/** Notifications in this browser. */
export type DeviceStatus = "loading" | "on" | "off" | "blocked" | "not-configured" | Exclude<PushSupport, "ok">;

type NotificationsContextValue = {
  items: AppNotification[];
  unread: number;
  /** One notification, or all of them without an id. */
  markRead: (id?: string) => void;
  device: DeviceStatus;
  /** Asks for permission if needed; call it from a click. */
  enable: () => Promise<void>;
  disable: () => Promise<void>;
  settings: NotificationSettings | null;
  setKindMuted: (kind: NotificationKind, muted: boolean) => Promise<void>;
};

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function useNotifications() {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications must be used inside <NotificationsProvider>");
  return value;
}

const MAX_ITEMS = 40;

/** The conversation a link opens, if it is one. */
const channelOf = (href: string | null) => (href?.startsWith("/dashboard/connect?") ? new URLSearchParams(href.split("?")[1]).get("c") : null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { isChannelOpen } = useConnect();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [device, setDevice] = useState<DeviceStatus>("loading");
  const deviceRef = useRef(device);
  useEffect(() => {
    deviceRef.current = device;
  }, [device]);

  const load = useCallback(async () => {
    try {
      const list = await api.notifications();
      setItems(list.notifications);
      setUnread(list.unread);
    } catch {
      // Keep what's there.
    }
  }, []);

  // Settings, then this browser's state. An allowed browser is subscribed again on every visit: the
  // subscription may have expired, or belong to whoever was signed in here before.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const support = pushSupport();
      const loaded = await api.notificationSettings().catch(() => null);
      if (cancelled) return;
      setSettings(loaded);
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (loaded && timeZone && loaded.timeZone !== timeZone) api.updateNotificationSettings({ timeZone }).catch(() => {});

      if (support !== "ok") return setDevice(support);
      if (!loaded?.publicKey) return setDevice("not-configured");
      if (Notification.permission === "denied") return setDevice("blocked");
      if (Notification.permission !== "granted" || isTurnedOffHere()) return setDevice("off");
      try {
        await subscribeDevice(loaded.publicKey);
        if (!cancelled) setDevice("on");
      } catch {
        if (!cancelled) setDevice("off");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useConnectEvents((event) => {
    if (event.type === "ready") load(); // first load, and catching up after a lost connection
    if (event.type === "notifications.read") {
      setItems((list) => list.map((n) => (!event.id || n.id === event.id ? { ...n, read: true } : n)));
      if (event.id) load();
      else setUnread(0);
    }
    if (event.type !== "notification") return;
    const { notification: n, tag, popup } = event;
    if (n.id) {
      setItems((list) => [n, ...list.filter((x) => x.id !== n.id)].slice(0, MAX_ITEMS));
      setUnread((count) => count + 1);
    }
    // Push delivers it when it's on; "off" was the member's choice.
    if (!popup || deviceRef.current !== "not-configured") return;
    if (!("Notification" in window) || Notification.permission !== "granted" || isTurnedOffHere()) return;
    const channel = channelOf(n.href);
    if (document.hasFocus() && channel && isChannelOpen(channel)) return;
    registerWorker()
      .then(() => navigator.serviceWorker.ready)
      .then((r) => r.showNotification(n.title, { body: n.description, tag: tag ?? n.id ?? undefined, icon: "/icons/icon-192.png", data: { href: n.href } }))
      .catch(() => {});
  });

  // The service worker asks whether a conversation is on screen, and hands over clicks.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent<{ type?: string; href?: string }>) => {
      const { type, href } = e.data ?? {};
      if (!href) return;
      if (type === "is-open") {
        const channel = channelOf(href);
        e.ports[0]?.postMessage(!!channel && isChannelOpen(channel));
      }
      if (type === "open") {
        e.ports[0]?.postMessage(true);
        router.push(href);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.startMessages();
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router, isChannelOpen]);

  const markRead = useCallback((id?: string) => {
    // Other tabs (and this one) update from the "notifications.read" event.
    api.markNotificationsRead(id).catch(() => {});
  }, []);

  const publicKey = settings?.publicKey ?? null;
  const enable = useCallback(async () => {
    if (!publicKey) return;
    // First, before anything async: Safari only asks as a direct result of a click.
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setDevice(permission === "denied" ? "blocked" : "off");
    await subscribeDevice(publicKey);
    setTurnedOffHere(false);
    setDevice("on");
  }, [publicKey]);

  const disable = useCallback(async () => {
    setTurnedOffHere(true);
    await unsubscribeDevice();
    setDevice("off");
  }, []);

  const muted = settings?.mutedKinds;
  const setKindMuted = useCallback(
    async (kind: NotificationKind, mute: boolean) => {
      const mutedKinds = [...(muted ?? []).filter((k) => k !== kind), ...(mute ? [kind] : [])];
      setSettings(await api.updateNotificationSettings({ mutedKinds }));
    },
    [muted],
  );

  const value = useMemo<NotificationsContextValue>(
    () => ({ items, unread, markRead, device, enable, disable, settings, setKindMuted }),
    [items, unread, markRead, device, enable, disable, settings, setKindMuted],
  );
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
