"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { ConnectEvent } from "@/types/connect";

// One live stream per browser tab for Zecroo Connect, opened as soon as the dashboard loads, so the
// sidebar badge works on every page, not only on /dashboard/connect. Notifications of every kind
// arrive on the same stream; NotificationsProvider handles them.

type Handler = (event: ConnectEvent) => void;

type ConnectContextValue = {
  /** The stream is open. */
  connected: boolean;
  /** Unread messages (muted channels excluded) and mentions / DMs, for the app sidebar badge. */
  unread: { enabled: boolean; unread: number; mentions: number };
  /** Listen to live events; returns the unsubscribe function. */
  subscribe: (handler: Handler) => () => void;
  /** Ask for an immediate unread refresh (after reading a channel). */
  refreshUnread: () => void;
  /** The Connect page is showing this channel: its messages don't pop up while you're looking at it. */
  setActiveChannel: (id: string | null) => void;
  isChannelOpen: (id: string) => boolean;
};

const ConnectContext = createContext<ConnectContextValue | null>(null);

export function useConnect() {
  const value = useContext(ConnectContext);
  if (!value) throw new Error("useConnect must be used inside <ConnectProvider>");
  return value;
}

/** Runs the handler for every live event while the component is mounted. */
export function useConnectEvents(handler: Handler) {
  const { subscribe } = useConnect();
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => subscribe((event) => ref.current(event)), [subscribe]);
}

export function ConnectProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const handlers = useRef(new Set<Handler>());
  const activeChannel = useRef<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState({ enabled: true, unread: 0, mentions: 0 });

  // Unread totals, refreshed at most every 800 ms however many events arrive.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadUnread = useCallback(async () => {
    try {
      const next = await api.connectUnread();
      setUnread({ enabled: next.enabled, unread: next.unread, mentions: next.mentions });
    } catch {
      // Keep the last known counts.
    }
  }, []);
  const refreshUnread = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(loadUnread, 800);
  }, [loadUnread]);

  useEffect(() => {
    // Initial counts; the stream keeps them fresh from here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadUnread();
    const source = new EventSource("/api/connect/events");
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false); // EventSource reconnects by itself
    source.onmessage = (e) => {
      let event: ConnectEvent;
      try {
        event = JSON.parse(e.data);
      } catch {
        return;
      }
      if (event.type === "ready") {
        setConnected(true);
        loadUnread(); // catch up on anything missed while reconnecting
      }
      if (event.type === "message.created" && event.message.user?.id !== user.id) refreshUnread();
      if (event.type === "read" || event.type === "channels" || event.type === "message.deleted" || event.type === "settings") refreshUnread();
      for (const handler of handlers.current) handler(event);
    };
    return () => {
      source.close();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [user.id, loadUnread, refreshUnread]);

  const subscribe = useCallback((handler: Handler) => {
    handlers.current.add(handler);
    return () => {
      handlers.current.delete(handler);
    };
  }, []);
  const setActiveChannel = useCallback((id: string | null) => {
    activeChannel.current = id;
  }, []);
  const isChannelOpen = useCallback((id: string) => activeChannel.current === id, []);

  const value = useMemo<ConnectContextValue>(
    () => ({ connected, unread, subscribe, refreshUnread, setActiveChannel, isChannelOpen }),
    [connected, unread, subscribe, refreshUnread, setActiveChannel, isChannelOpen],
  );

  return <ConnectContext.Provider value={value}>{children}</ConnectContext.Provider>;
}
