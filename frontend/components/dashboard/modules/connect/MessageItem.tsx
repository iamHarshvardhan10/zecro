"use client";

import {
  Bookmark,
  BookmarkCheck,
  Download,
  ExternalLink,
  File as FileIcon,
  Link2,
  MessageSquareText,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  SmilePlus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { memo, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Attachment, Message } from "@/types/connect";

import { MessageEditor } from "./Composer";
import { MessageBody, QUICK_REACTIONS, clock, fileSize, isImage, shortWhen, type UserMap } from "./connectFormat";
import { EmojiGrid, Popover } from "./connectUi";

type MessageItemProps = {
  message: Message;
  users: UserMap;
  meId: string;
  /** Same author a moment ago: hide the avatar and name. */
  grouped?: boolean;
  /** Shown inside a thread: no "reply in thread" or reply summary. */
  inThread?: boolean;
  highlight?: boolean;
  /** Posting is off (archived channel, not a member): only reading actions remain. */
  readOnly?: boolean;
  canModerate: boolean;
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  onOpenThread?: (message: Message) => void;
  onOpenProfile?: (userId: string) => void;
  onSavedChange?: (id: string, saved: boolean) => void;
};

/** The Zecroo "app" avatar for app updates. */
function AppAvatar() {
  return <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-lime text-sm font-bold text-ink">Z</span>;
}

function Attachments({ files }: { files: Attachment[] }) {
  const [open, setOpen] = useState<Attachment | null>(null);
  const images = files.filter((f) => isImage(f.contentType));
  const others = files.filter((f) => !isImage(f.contentType));
  return (
    <div className="mt-1.5 space-y-1.5">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((f) => (
            <button key={f.id} type="button" onClick={() => setOpen(f)} className="overflow-hidden rounded-lg border border-border hover:opacity-90">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={api.connectFileUrl(f.id)} alt={f.name} loading="lazy" className="max-h-60 max-w-72 object-cover" />
            </button>
          ))}
        </div>
      )}
      {others.map((f) => (
        <a
          key={f.id}
          href={api.connectFileUrl(f.id, true)}
          className="flex w-fit max-w-sm items-center gap-3 rounded-lg border border-border bg-white px-3 py-2 hover:bg-surface"
        >
          <span className="grid size-9 place-items-center rounded-lg bg-brand-blue-soft text-[#2f68c0]">
            <FileIcon className="size-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm text-ink">{f.name}</span>
            <span className="block text-xs text-ink-subtle">
              {fileSize(f.size)} · {f.contentType.split("/")[1]?.toUpperCase() ?? "FILE"}
            </span>
          </span>
          <Download className="ml-2 size-4 text-ink-muted" aria-hidden />
        </a>
      ))}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-4xl! p-2">
          <DialogTitle className="sr-only">{open?.name}</DialogTitle>
          {open && (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={api.connectFileUrl(open.id)} alt={open.name} className="max-h-[75vh] w-full rounded-lg object-contain" />
              <div className="flex items-center justify-between px-2 pb-1 text-sm">
                <span className="truncate text-ink-muted">{open.name}</span>
                <a href={api.connectFileUrl(open.id, true)} className="flex items-center gap-1 text-ink hover:underline">
                  <Download className="size-4" /> Download
                </a>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ActionButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-surface hover:text-ink [&_svg]:size-4">
      {children}
    </button>
  );
}

export const MessageItem = memo(function MessageItem({
  message: m,
  users,
  meId,
  grouped,
  inThread,
  highlight,
  readOnly,
  canModerate,
  editing,
  onEditingChange,
  onOpenThread,
  onOpenProfile,
  onSavedChange,
}: MessageItemProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const own = m.user?.id === meId;
  const author = m.user ? users.get(m.user.id) : undefined;
  const run = (action: () => Promise<unknown>) => {
    setError(null);
    action().catch((err) => setError(err instanceof Error ? err.message : "Something went wrong"));
  };
  const react = (emoji: string) => run(() => api.toggleReaction(m.id, emoji));

  if (m.kind === "system") {
    return (
      <div className="flex items-baseline gap-2 py-1 pl-14 text-xs text-ink-muted">
        <span>
          <span className="font-medium text-ink">{m.user?.name ?? "Someone"}</span> {m.body}
        </span>
        <span className="text-ink-subtle">{clock(m.createdAt)}</span>
      </div>
    );
  }

  const deleted = !!m.deletedAt;
  const mentioned = !own && (m.mentions.includes(meId) || m.mentionsAll);

  return (
    <div
      id={`msg-${m.id}`}
      className={cn(
        "group relative flex gap-3 px-4 transition-colors hover:bg-surface/70",
        grouped ? "py-0.5" : "pt-2 pb-0.5",
        highlight && "animate-pulse bg-amber-50",
        mentioned && "border-l-2 border-amber-400 bg-amber-50/40",
        m.pinnedAt && "bg-brand-lime-soft/30",
      )}
    >
      <div className="w-8 shrink-0">
        {grouped ? (
          <span className="invisible pt-0.5 text-[10px] text-ink-subtle group-hover:visible">{clock(m.createdAt)}</span>
        ) : m.kind === "app" ? (
          <AppAvatar />
        ) : (
          <button type="button" onClick={() => m.user && onOpenProfile?.(m.user.id)} aria-label={`${m.user?.name ?? "Member"}'s profile`}>
            <UserAvatar name={m.user?.name ?? "Former member"} />
          </button>
        )}
      </div>

      <div className="min-w-0 flex-1">
        {m.pinnedAt && !grouped && (
          <p className="flex items-center gap-1 text-[11px] text-[#55700a]">
            <Pin className="size-3" aria-hidden /> Pinned by {m.pinnedBy?.id === meId ? "you" : (m.pinnedBy?.name ?? "someone")}
          </p>
        )}
        {!grouped && (
          <div className="flex items-baseline gap-2">
            {m.kind === "app" ? (
              <>
                <span className="text-sm font-semibold text-ink">Zecroo</span>
                <span className="rounded bg-surface px-1 text-[10px] font-medium text-ink-muted">APP</span>
              </>
            ) : (
              <button type="button" onClick={() => m.user && onOpenProfile?.(m.user.id)} className="text-sm font-semibold text-ink hover:underline">
                {m.user?.name ?? "Former member"}
              </button>
            )}
            {author?.status?.emoji && <span title={author.status.text ?? ""}>{author.status.emoji}</span>}
            <span className="text-xs text-ink-subtle">{clock(m.createdAt)}</span>
            {m.parentId && m.alsoInChannel && !inThread && (
              <button type="button" onClick={() => onOpenThread?.({ ...m, id: m.parentId! })} className="text-xs text-[#2f68c0] hover:underline">
                replied to a thread
              </button>
            )}
          </div>
        )}

        {editing ? (
          <MessageEditor
            initial={m.body}
            users={users}
            onCancel={() => onEditingChange?.(false)}
            onSave={async (body) => {
              await api.editMessage(m.id, body);
              onEditingChange?.(false);
            }}
          />
        ) : deleted ? (
          <p className="text-sm text-ink-subtle italic">This message was deleted.</p>
        ) : (
          <>
            {m.kind === "app" && m.meta?.title && <p className="text-sm font-medium text-ink">{m.meta.title}</p>}
            {m.body && <MessageBody body={m.body} users={users} meId={meId} />}
            {m.editedAt && <span className="text-[11px] text-ink-subtle">(edited)</span>}
            {m.kind === "app" && m.meta?.href && (
              <Link href={m.meta.href} className="mt-1 inline-flex items-center gap-1 text-xs text-[#2f68c0] hover:underline">
                Open in Zecroo <ExternalLink className="size-3" />
              </Link>
            )}
            {m.attachments.length > 0 && <Attachments files={m.attachments} />}
          </>
        )}

        {m.reactions.length > 0 && !deleted && (
          <div className="mt-1 flex flex-wrap gap-1">
            {m.reactions.map((r) => {
              const mine = r.userIds.includes(meId);
              const names = r.userIds.map((id) => (id === meId ? "You" : (users.get(id)?.name ?? "Someone")));
              return (
                <Tooltip key={r.emoji}>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => react(r.emoji)}
                        className={cn(
                          "flex h-6 items-center gap-1 rounded-full border px-2 text-xs",
                          mine ? "border-[#2f68c0]/40 bg-brand-blue-soft text-[#2f68c0]" : "border-border bg-white text-ink-muted hover:border-ink/20",
                        )}
                      />
                    }
                  >
                    <span>{r.emoji}</span>
                    <span className="font-medium">{r.count}</span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {names.join(", ")} reacted with {r.emoji}
                  </TooltipContent>
                </Tooltip>
              );
            })}
            {!readOnly && (
              <button type="button" aria-label="Add reaction" onClick={() => setPickerOpen(true)} className="grid h-6 w-8 place-items-center rounded-full border border-border bg-white text-ink-muted hover:text-ink">
                <SmilePlus className="size-3.5" />
              </button>
            )}
          </div>
        )}

        {!inThread && m.replyCount > 0 && !m.parentId && (
          <button
            type="button"
            onClick={() => onOpenThread?.(m)}
            className="mt-1 -ml-1 flex items-center gap-2 rounded-lg border border-transparent px-1 py-1 text-xs hover:border-border hover:bg-white"
          >
            <span className="flex -space-x-1.5">
              {m.replyUserIds.slice(0, 4).map((id) => (
                <UserAvatar key={id} name={users.get(id)?.name ?? "?"} size="sm" className="ring-2 ring-white" />
              ))}
            </span>
            <span className="font-medium text-[#2f68c0]">
              {m.replyCount} {m.replyCount === 1 ? "reply" : "replies"}
            </span>
            {m.lastReplyAt && <span className="text-ink-subtle">Last reply {shortWhen(m.lastReplyAt)}</span>}
          </button>
        )}

        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>

      {/* Hover toolbar */}
      {!deleted && !editing && (
        <div
          className={cn(
            "absolute -top-3 right-4 z-10 items-center rounded-lg border border-border bg-white p-0.5 shadow-sm",
            pickerOpen ? "flex" : "hidden group-focus-within:flex group-hover:flex",
          )}
        >
          {!readOnly &&
            QUICK_REACTIONS.slice(0, 3).map((emoji) => (
              <button key={emoji} type="button" onClick={() => react(emoji)} className="grid size-7 place-items-center rounded-md text-base hover:bg-surface" aria-label={`React ${emoji}`}>
                {emoji}
              </button>
            ))}
          {!readOnly && (
            <Popover
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              side="bottom"
              align="end"
              trigger={
                <ActionButton label="Add reaction" onClick={() => setPickerOpen((o) => !o)}>
                  <SmilePlus />
                </ActionButton>
              }
            >
              <EmojiGrid
                onPick={(emoji) => {
                  react(emoji);
                  setPickerOpen(false);
                }}
              />
            </Popover>
          )}
          {!inThread && !m.parentId && m.kind !== "app" && (
            <ActionButton label="Reply in thread" onClick={() => onOpenThread?.(m)}>
              <MessageSquareText />
            </ActionButton>
          )}
          {!inThread && !m.parentId && m.kind === "app" && !readOnly && (
            <ActionButton label="Discuss in thread" onClick={() => onOpenThread?.(m)}>
              <MessageSquareText />
            </ActionButton>
          )}
          <ActionButton
            label={m.saved ? "Remove from saved" : "Save for later"}
            onClick={() =>
              run(async () => {
                const r = await api.saveMessage(m.id, !m.saved);
                onSavedChange?.(m.id, r.saved);
              })
            }
          >
            {m.saved ? <BookmarkCheck className="text-[#7a3fc4]" /> : <Bookmark />}
          </ActionButton>
          <DropdownMenu>
            <DropdownMenuTrigger render={<button type="button" aria-label="More actions" className="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-surface hover:text-ink" />}>
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {!readOnly && (
                <DropdownMenuItem onClick={() => run(() => api.pinMessage(m.id, !m.pinnedAt))}>
                  {m.pinnedAt ? <PinOff /> : <Pin />} {m.pinnedAt ? "Unpin from channel" : "Pin to channel"}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() =>
                  navigator.clipboard?.writeText(
                    `${window.location.origin}/dashboard/connect?c=${m.channelId}&m=${m.id}${m.parentId ? `&t=${m.parentId}` : ""}`,
                  )
                }
              >
                <Link2 /> Copy link
              </DropdownMenuItem>
              {own && !readOnly && m.kind === "message" && (
                <DropdownMenuItem onClick={() => onEditingChange?.(true)}>
                  <Pencil /> Edit message
                </DropdownMenuItem>
              )}
              {(own || canModerate) && m.kind !== "app" && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
                    <Trash2 /> Delete message
                  </DropdownMenuItem>
                </>
              )}
              {canModerate && m.kind === "app" && (
                <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
                  <Trash2 /> Delete update
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this message?"
        description={own ? "This can't be undone. Replies in its thread stay." : `You're deleting ${m.user?.name ?? "this"} message as an admin. This can't be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => api.deleteMessage(m.id)}
      />
    </div>
  );
});
