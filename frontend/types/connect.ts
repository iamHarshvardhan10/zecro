/** Zecroo Connect, the organization's team chat. Mirrors backend/src/services/connect.service.js. */

import type { AppNotification } from "./notifications";

export type ChannelKind = "public" | "private" | "direct";

export type ConnectStatus = {
  emoji: string | null;
  text: string | null;
  until: string | null;
  dndUntil: string | null;
} | null;

export type ConnectUser = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  designation: string | null;
  department: string | null;
  online: boolean;
  status: ConnectStatus;
};

export type Channel = {
  id: string;
  kind: ChannelKind;
  name: string | null;
  topic: string | null;
  description: string | null;
  isDefault: boolean;
  archivedAt: string | null;
  lastMessageAt: string | null;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  memberCount: number;
  memberIds?: string[];
  isMember: boolean;
  isAdmin: boolean;
  canManage: boolean;
  muted: boolean;
  starred: boolean;
  lastReadAt: string | null;
  unread: number;
  mentions: number;
};

export type ChannelDetail = Channel & {
  members: { id: string; name: string; isAdmin: boolean; joinedAt: string }[];
  pinnedCount: number;
  fileCount: number;
};

export type Attachment = { id: string; name: string; contentType: string; size: number };

export type Reaction = { emoji: string; count: number; userIds: string[] };

export type Message = {
  id: string;
  channelId: string;
  parentId: string | null;
  user: { id: string; name: string } | null;
  body: string;
  kind: "message" | "system" | "app";
  mentions: string[];
  mentionsAll: boolean;
  alsoInChannel: boolean;
  replyCount: number;
  lastReplyAt: string | null;
  replyUserIds: string[];
  meta: { event?: string; title?: string; href?: string } | null;
  editedAt: string | null;
  deletedAt: string | null;
  pinnedAt: string | null;
  pinnedBy: { id: string; name: string } | null;
  createdAt: string;
  reactions: Reaction[];
  attachments: Attachment[];
  /** Saved by the signed-in member (missing on live events: keep the known value). */
  saved?: boolean;
};

/** A message in a list across channels (saved, activity, search). */
export type ListedMessage = Message & {
  channel: { id: string; name: string | null; kind: ChannelKind };
  reason?: "mention" | "reply" | "channel";
};

export type ConnectBootstrap = {
  settings: { enabled: boolean; membersCanCreate: boolean; canManage: boolean };
  meId: string;
  users: ConnectUser[];
  channels: Channel[];
};

export type MessagePage = { messages: Message[]; hasMore: boolean; hasNewer: boolean };

export type ChannelFile = Attachment & {
  createdAt: string;
  messageId: string;
  uploadedBy: { id: string; name: string } | null;
};

export type ConnectAppEvent =
  | "deal_won"
  | "proposal_accepted"
  | "proposal_declined"
  | "invoice_payment"
  | "leave_requested"
  | "member_joined";

export type ConnectSettings = {
  enabled: boolean;
  membersCanCreate: boolean;
  updatesChannelId: string | null;
  updateEvents: ConnectAppEvent[];
  channels: { id: string; name: string }[];
  events: ConnectAppEvent[];
  stats: { channels: number; messages: number };
};

/** Events on the live stream (GET /api/connect/events). */
export type ConnectEvent =
  /** A new notification (see NotificationsProvider); popup: it may pop up under the member's settings. */
  | { type: "notification"; notification: AppNotification; tag: string | null; popup: boolean }
  | { type: "notifications.read"; id: string | null }
  | { type: "ready" }
  | { type: "message.created"; message: Message }
  | { type: "message.updated"; message: Message }
  | { type: "message.deleted"; id: string; channelId: string; parentId: string | null }
  | { type: "channels" }
  | { type: "settings" }
  | { type: "read"; channelId: string; lastReadAt: string }
  | { type: "typing"; channelId: string; parentId: string | null; user: { id: string; name: string } }
  | { type: "presence"; userId: string; online: boolean }
  | { type: "status"; userId: string; status: ConnectStatus };
