"use client";

import { createContext, useContext } from "react";

import type { Channel, ConnectBootstrap, ConnectUser, Message } from "@/types/connect";

import type { UserMap } from "./connectFormat";

/** What the main area shows. */
export type View =
  | { type: "channel"; id: string; around?: string }
  | { type: "activity" }
  | { type: "saved" }
  | { type: "search"; q: string }
  | { type: "browse" };

/** What the right-hand panel shows. */
export type Pane =
  | { type: "thread"; messageId: string; channelId: string; highlight?: string }
  | { type: "details"; channelId: string; tab?: "about" | "members" | "pins" | "files" | "settings" }
  | { type: "profile"; userId: string }
  | null;

export type TypingEntry = { channelId: string; parentId: string | null; user: { id: string; name: string }; until: number };

export type Workspace = {
  boot: ConnectBootstrap;
  meId: string;
  me: ConnectUser | undefined;
  users: UserMap;
  channels: Channel[];
  channelById: Map<string, Channel>;
  view: View;
  pane: Pane;
  typing: TypingEntry[];
  go: (view: View) => void;
  openPane: (pane: Pane) => void;
  /** Opens a channel and, if given, scrolls to (and highlights) a message, opening its thread when it is a reply. */
  openMessage: (message: Pick<Message, "id" | "channelId" | "parentId">) => void;
  /** Opens the DM with these people (creating it if needed). */
  openDirect: (userIds: string[]) => Promise<void>;
  /** Refetch channels and people (after joining, creating, renaming…). */
  refresh: () => void;
  /** Change one channel locally (unread counts, lastReadAt…). */
  patchChannel: (id: string, patch: Partial<Channel>) => void;
};

export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside the Connect workspace");
  return value;
}
