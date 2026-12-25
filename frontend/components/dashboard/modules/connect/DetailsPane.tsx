"use client";

import { Archive, Bell, BellOff, Download, File as FileIcon, Hash, Loader2, Lock, LogOut, Pin, ShieldCheck, Trash2, UserMinus, X } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ChannelDetail, ChannelFile, ListedMessage } from "@/types/connect";

import { useConnectEvents } from "./ConnectProvider";
import { MessageBody, channelLabel, fileSize, isImage, shortWhen } from "./connectFormat";
import { PresenceAvatar } from "./connectUi";
import { PeoplePicker } from "./PeoplePicker";
import { useWorkspace, type Pane } from "./workspace";

type Tab = NonNullable<Extract<Pane, { type: "details" }>["tab"]>;

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

export function DetailsPane({ channelId, tab: initialTab = "about" }: { channelId: string; tab?: Tab }) {
  const ws = useWorkspace();
  const [channel, setChannel] = useState<ChannelDetail | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [error, setError] = useState<string | null>(null);
  // Opening the panel again on another tab (e.g. the header's Members button) switches to it.
  const [opened, setOpened] = useState(`${channelId}:${initialTab}`);
  if (opened !== `${channelId}:${initialTab}`) {
    setOpened(`${channelId}:${initialTab}`);
    setTab(initialTab);
  }

  const load = useCallback(() => {
    api.channel(channelId).then(setChannel, (err) => setError(errorText(err)));
  }, [channelId]);
  useEffect(load, [load]);
  useConnectEvents((e) => {
    if (e.type === "channels") load();
  });

  const tabs: { value: Tab; label: string }[] = [
    { value: "about", label: "About" },
    ...(channel?.kind !== "direct" ? [{ value: "members" as Tab, label: `Members${channel ? ` ${channel.members.length}` : ""}` }] : []),
    { value: "pins", label: "Pins" },
    { value: "files", label: "Files" },
    ...(channel?.canManage ? [{ value: "settings" as Tab, label: "Settings" }] : []),
  ];

  const title = channel ? (channel.kind === "direct" ? channelLabel(channel, ws.users, ws.meId) : `#${channel.name}`) : "Details";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        {channel?.kind === "private" ? <Lock className="size-4 text-ink-muted" /> : channel?.kind === "public" ? <Hash className="size-4 text-ink-muted" /> : null}
        <p className="min-w-0 flex-1 truncate font-semibold text-ink">{title}</p>
        <Button variant="ghost" size="icon-sm" aria-label="Close details" onClick={() => ws.openPane(null)}>
          <X />
        </Button>
      </div>
      <div className="flex gap-1 overflow-x-auto border-b border-border px-3">
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={cn("shrink-0 border-b-2 px-2 py-2 text-sm", tab === t.value ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink")}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
        ) : !channel ? (
          <Loader2 className="mx-auto mt-8 size-5 animate-spin text-ink-muted" />
        ) : tab === "about" ? (
          <AboutTab channel={channel} onChange={setChannel} />
        ) : tab === "members" ? (
          <MembersTab channel={channel} onChange={setChannel} />
        ) : tab === "pins" ? (
          <PinsTab channelId={channelId} />
        ) : tab === "files" ? (
          <FilesTab channelId={channelId} />
        ) : (
          <SettingsTab channel={channel} onChange={setChannel} />
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      {children}
    </div>
  );
}

function EditableText({ value, placeholder, multiline, canEdit, onSave }: { value: string | null; placeholder: string; multiline?: boolean; canEdit: boolean; onSave: (v: string | null) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!editing) {
    return (
      <div className="group flex items-start gap-2">
        <p className={cn("flex-1 text-sm whitespace-pre-wrap", value ? "text-ink" : "text-ink-subtle")}>{value || placeholder}</p>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setDraft(value ?? "");
              setEditing(true);
            }}
            className="text-xs text-[#2f68c0] hover:underline"
          >
            Edit
          </button>
        )}
      </div>
    );
  }
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(draft.trim() || null);
      setEditing(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="space-y-2">
      {multiline ? (
        <Textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={1000} />
      ) : (
        <Input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={250} onKeyDown={(e) => e.key === "Enter" && save()} />
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
          Cancel
        </Button>
        <Button size="sm" onClick={save} disabled={saving}>
          {saving && <Loader2 className="animate-spin" />} Save
        </Button>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

function AboutTab({ channel, onChange }: { channel: ChannelDetail; onChange: (c: ChannelDetail) => void }) {
  const ws = useWorkspace();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isDm = channel.kind === "direct";

  const toggleMute = () =>
    api.updateMembership(channel.id, { muted: !channel.muted }).then(
      () => {
        onChange({ ...channel, muted: !channel.muted });
        ws.patchChannel(channel.id, { muted: !channel.muted });
      },
      (err) => setError(errorText(err)),
    );

  return (
    <div className="space-y-5">
      {!isDm && (
        <>
          <Field label="Topic">
            <EditableText
              value={channel.topic}
              placeholder="Add a topic"
              canEdit={channel.isMember && !channel.archivedAt}
              onSave={async (topic) => onChange(await api.updateChannel(channel.id, { topic }))}
            />
          </Field>
          <Field label="Description">
            <EditableText
              value={channel.description}
              placeholder="What's this channel for?"
              multiline
              canEdit={channel.canManage}
              onSave={async (description) => onChange(await api.updateChannel(channel.id, { description }))}
            />
          </Field>
          <Field label="Created">
            <p className="text-sm text-ink">
              {channel.createdBy ? `By ${channel.createdBy.name} on ` : ""}
              {new Date(channel.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
            </p>
          </Field>
          <Field label="Visibility">
            <p className="flex items-center gap-1.5 text-sm text-ink">
              {channel.kind === "private" ? <Lock className="size-3.5" /> : <Hash className="size-3.5" />}
              {channel.kind === "private" ? "Private: only invited members" : "Public: anyone in the organization can join"}
              {channel.isDefault && " · everyone is a member"}
            </p>
          </Field>
        </>
      )}
      {isDm && (
        <div className="space-y-2">
          {(channel.memberIds ?? []).map((id) => {
            const u = ws.users.get(id);
            return (
              <button key={id} type="button" onClick={() => ws.openPane({ type: "profile", userId: id })} className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left hover:bg-surface">
                <PresenceAvatar user={u} name={u?.name ?? "Member"} />
                <span className="text-sm text-ink">
                  {u?.name ?? "Former member"}
                  {id === ws.meId && " (you)"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {channel.isMember && (
        <div className="space-y-2 border-t border-border pt-4">
          <button type="button" onClick={toggleMute} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-ink hover:bg-surface">
            {channel.muted ? <Bell className="size-4" /> : <BellOff className="size-4" />}
            {channel.muted ? "Unmute: show unread counts again" : "Mute: no unread count or notifications"}
          </button>
          {!isDm && !channel.isDefault && (
            <button type="button" onClick={() => setConfirmLeave(true)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-red-600 hover:bg-red-50">
              <LogOut className="size-4" /> Leave channel
            </button>
          )}
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}

      <ConfirmDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title={`Leave #${channel.name}?`}
        description={channel.kind === "private" ? "You won't be able to rejoin unless someone adds you back." : "You can rejoin any time from Browse channels."}
        confirmLabel="Leave"
        destructive
        onConfirm={async () => {
          await api.leaveChannel(channel.id);
          ws.openPane(null);
          ws.refresh();
          if (channel.kind === "private") ws.go({ type: "activity" });
        }}
      />
    </div>
  );
}

function MembersTab({ channel, onChange }: { channel: ChannelDetail; onChange: (c: ChannelDetail) => void }) {
  const ws = useWorkspace();
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canAdd = !channel.archivedAt && (channel.kind === "public" ? channel.isMember : channel.canManage);

  const add = async () => {
    setPending(true);
    setError(null);
    try {
      onChange(await api.addChannelMembers(channel.id, picked));
      setPicked([]);
      setAdding(false);
      ws.refresh();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  };

  const act = (fn: () => Promise<unknown>) => {
    setError(null);
    fn().then(() => api.channel(channel.id).then(onChange), (err) => setError(errorText(err)));
  };

  if (adding) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium text-ink">Add people to #{channel.name}</p>
        <PeoplePicker users={ws.users} meId={ws.meId} selected={picked} onChange={setPicked} exclude={channel.members.map((m) => m.id)} />
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setAdding(false)}>
            Cancel
          </Button>
          <Button size="sm" disabled={!picked.length || pending} onClick={add}>
            {pending && <Loader2 className="animate-spin" />} Add {picked.length || ""}
          </Button>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {canAdd && (
        <Button size="sm" variant="outline" className="w-full" onClick={() => setAdding(true)}>
          Add people
        </Button>
      )}
      <ul className="space-y-0.5">
        {channel.members.map((m) => {
          const u = ws.users.get(m.id);
          return (
            <li key={m.id} className="group flex items-center gap-3 rounded-lg px-1.5 py-1.5 hover:bg-surface">
              <button type="button" onClick={() => ws.openPane({ type: "profile", userId: m.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <PresenceAvatar user={u} name={m.name} />
                <span className="min-w-0">
                  <span className="block truncate text-sm text-ink">
                    {m.name}
                    {m.id === ws.meId && <span className="text-ink-subtle"> (you)</span>}
                  </span>
                  {u?.designation && <span className="block truncate text-xs text-ink-subtle">{u.designation}</span>}
                </span>
              </button>
              {m.isAdmin && <span className="rounded bg-surface px-1.5 text-[10px] font-medium text-ink-muted">Admin</span>}
              {channel.canManage && m.id !== ws.meId && (
                <span className="hidden gap-0.5 group-hover:flex">
                  <Button variant="ghost" size="icon-xs" title={m.isAdmin ? "Remove admin" : "Make channel admin"} onClick={() => act(() => api.setChannelAdmin(channel.id, m.id, !m.isAdmin))}>
                    <ShieldCheck />
                  </Button>
                  {!channel.isDefault && (
                    <Button variant="ghost" size="icon-xs" title="Remove from channel" onClick={() => act(() => api.removeChannelMember(channel.id, m.id))}>
                      <UserMinus />
                    </Button>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

function PinsTab({ channelId }: { channelId: string }) {
  const ws = useWorkspace();
  const [pins, setPins] = useState<ListedMessage[] | null>(null);
  const load = useCallback(() => {
    api.channelPins(channelId).then(setPins, () => setPins([]));
  }, [channelId]);
  useEffect(load, [load]);
  useConnectEvents((e) => {
    if (e.type === "message.updated" && e.message.channelId === channelId) load();
  });
  if (!pins) return <Loader2 className="mx-auto mt-8 size-5 animate-spin text-ink-muted" />;
  if (!pins.length) {
    return (
      <div className="py-10 text-center text-sm text-ink-muted">
        <Pin className="mx-auto mb-2 size-5" />
        Nothing pinned yet. Pin important messages from a message&apos;s ⋯ menu.
      </div>
    );
  }
  return (
    <ul className="space-y-2">
      {pins.map((m) => (
        <li key={m.id}>
          <button type="button" onClick={() => ws.openMessage(m)} className="w-full rounded-lg border border-border p-3 text-left hover:bg-surface">
            <p className="mb-1 text-xs text-ink-muted">
              <b className="text-ink">{m.user?.name ?? "Zecroo"}</b> · {shortWhen(m.createdAt)}
            </p>
            <div className="line-clamp-4">
              <MessageBody body={m.body || (m.attachments.length ? `📎 ${m.attachments.map((a) => a.name).join(", ")}` : "")} users={ws.users} meId={ws.meId} />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

function FilesTab({ channelId }: { channelId: string }) {
  const [files, setFiles] = useState<ChannelFile[] | null>(null);
  useEffect(() => {
    api.channelFiles(channelId).then(setFiles, () => setFiles([]));
  }, [channelId]);
  if (!files) return <Loader2 className="mx-auto mt-8 size-5 animate-spin text-ink-muted" />;
  if (!files.length) return <p className="py-10 text-center text-sm text-ink-muted">No files shared here yet.</p>;
  return (
    <ul className="space-y-1">
      {files.map((f) => (
        <li key={f.id}>
          <a href={api.connectFileUrl(f.id, true)} className="flex items-center gap-3 rounded-lg p-2 hover:bg-surface">
            {isImage(f.contentType) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={api.connectFileUrl(f.id)} alt="" className="size-10 rounded-lg object-cover" />
            ) : (
              <span className="grid size-10 place-items-center rounded-lg bg-brand-blue-soft text-[#2f68c0]">
                <FileIcon className="size-4" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-ink">{f.name}</span>
              <span className="block text-xs text-ink-subtle">
                {fileSize(f.size)} · {f.uploadedBy?.name ?? "Former member"} · {shortWhen(f.createdAt)}
              </span>
            </span>
            <Download className="size-4 text-ink-muted" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function SettingsTab({ channel, onChange }: { channel: ChannelDetail; onChange: (c: ChannelDetail) => void }) {
  const ws = useWorkspace();
  const [name, setName] = useState(channel.name ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"archive" | "delete" | null>(null);
  const isAdmin = ws.boot.settings.canManage;

  const run = async (fn: () => Promise<ChannelDetail>) => {
    setPending(true);
    setError(null);
    try {
      onChange(await fn());
      ws.refresh();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="channel-name">Channel name</Label>
        <div className="flex gap-2">
          <Input id="channel-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <Button size="sm" disabled={pending || !name.trim() || name === channel.name} onClick={() => run(() => api.updateChannel(channel.id, { name }))}>
            Rename
          </Button>
        </div>
        <p className="text-xs text-ink-subtle">Lower-case letters, numbers and dashes. Spaces become dashes.</p>
      </div>

      {isAdmin && !channel.isDefault && (
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-ink">Private channel</p>
            <p className="text-xs text-ink-muted">Only members can see it and its messages.</p>
          </div>
          <Switch
            checked={channel.kind === "private"}
            disabled={pending}
            onCheckedChange={(on) => run(() => api.updateChannel(channel.id, { kind: on ? "private" : "public" }))}
          />
        </div>
      )}

      {!channel.isDefault && (
        <div className="space-y-2 border-t border-border pt-4">
          <Button variant="outline" className="w-full justify-start" disabled={pending} onClick={() => (channel.archivedAt ? run(() => api.archiveChannel(channel.id, false)) : setConfirm("archive"))}>
            <Archive /> {channel.archivedAt ? "Unarchive channel" : "Archive channel"}
          </Button>
          {isAdmin && (
            <Button variant="outline" className="w-full justify-start text-red-600 hover:bg-red-50 hover:text-red-700" disabled={pending} onClick={() => setConfirm("delete")}>
              <Trash2 /> Delete channel
            </Button>
          )}
        </div>
      )}
      {channel.isDefault && <p className="text-xs text-ink-subtle">#{channel.name} is a default channel: everyone is in it, and it can&apos;t be archived or deleted.</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      <ConfirmDialog
        open={confirm === "archive"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Archive #${channel.name}?`}
        description="No one can post in it any more. Its messages stay searchable and it can be unarchived later."
        confirmLabel="Archive"
        onConfirm={async () => {
          onChange(await api.archiveChannel(channel.id, true));
          ws.refresh();
        }}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Delete #${channel.name}?`}
        description="Every message and file in it is deleted for everyone. This can't be undone. Archive it instead to keep the history."
        confirmLabel="Delete channel"
        destructive
        onConfirm={async () => {
          await api.deleteChannel(channel.id);
          ws.openPane(null);
          ws.refresh();
          ws.go({ type: "activity" });
        }}
      />
    </div>
  );
}
