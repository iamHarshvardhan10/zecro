/** Mirrors backend/src/services/notification.service.js. */

export type NotificationKind = "direct" | "channel" | "meeting" | "schedule" | "task" | "summary" | "approval" | "business";

export type AppNotification = {
  /** null for popups that aren't kept in the bell menu (chat messages). */
  id: string | null;
  kind: NotificationKind | "general";
  title: string;
  description: string;
  href: string | null;
  read: boolean;
  createdAt: string;
};

export type NotificationSettings = {
  kinds: NotificationKind[];
  mutedKinds: NotificationKind[];
  timeZone: string | null;
  /** Needed to subscribe a browser; null when push isn't set up on the server. */
  publicKey: string | null;
};
