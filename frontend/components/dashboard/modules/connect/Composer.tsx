"use client";

import { AtSign, Bold, Code, File as FileIcon, Italic, Loader2, Paperclip, SendHorizonal, Smile, Strikethrough, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Message } from "@/types/connect";

import { fileSize, isImage, type UserMap } from "./connectFormat";
import { EmojiGrid, Popover, PresenceAvatar } from "./connectUi";

type Upload = { key: string; name: string; size: number; type: string; id?: string; error?: string; preview?: string };

/** "@Asha Rao" in the text box ↔ "<@id>" in the stored message. */
export function tokensToText(body: string, users: UserMap) {
  return body.replace(/<@([0-9a-f-]{36})>/g, (_, id) => `@${users.get(id)?.name ?? "unknown"}`).replace(/<!(channel|here)>/g, "@$1");
}

function textToTokens(text: string, users: UserMap) {
  // Longest names first so "@Asha Rao" wins over "@Asha".
  const people = [...users.values()].filter((u) => u.isActive).sort((a, b) => b.name.length - a.name.length);
  let out = text.replace(/(^|\s)@(channel|here)\b/g, "$1<!$2>");
  for (const u of people) {
    const escaped = u.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(^|[\\s(])@${escaped}(?![\\w])`, "g"), `$1<@${u.id}>`);
  }
  return out;
}

type ComposerProps = {
  channelId: string;
  parentId?: string | null;
  placeholder: string;
  users: UserMap;
  meId: string;
  /** Offer "Also send to #channel" (thread replies). */
  channelName?: string | null;
  disabled?: string | null;
  autoFocus?: boolean;
  onSent?: (message: Message) => void;
  /** Up arrow in an empty box: edit your last message. */
  onEditLast?: () => void;
};

export function Composer({ channelId, parentId = null, placeholder, users, meId, channelName, disabled, autoFocus, onSent, onEditLast }: ComposerProps) {
  const draftKey = `connect-draft:${channelId}:${parentId ?? ""}`;
  const [text, setText] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [alsoInChannel, setAlsoInChannel] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [mention, setMention] = useState<{ query: string; start: number; index: number } | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const lastTyping = useRef(0);

  // Drafts survive switching channels.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText(localStorage.getItem(draftKey) ?? "");
    setUploads([]);
    setError(null);
    if (autoFocus) box.current?.focus();
  }, [draftKey, autoFocus]);
  useEffect(() => {
    if (text) localStorage.setItem(draftKey, text);
    else localStorage.removeItem(draftKey);
  }, [text, draftKey]);

  // Grow with the text, up to a limit.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [text]);

  const suggestions = useMemo(() => {
    if (!mention) return [];
    const q = mention.query.toLowerCase();
    const people = [...users.values()]
      .filter((u) => u.isActive && u.name.toLowerCase().includes(q))
      .slice(0, 6)
      .map((u) => ({ key: u.id, label: u.name, sub: u.designation ?? u.email, insert: u.name, user: u }));
    const everyone = [
      { key: "channel", label: "@channel", sub: "Notify everyone in this channel", insert: "channel", user: undefined },
      { key: "here", label: "@here", sub: "Notify everyone online", insert: "here", user: undefined },
    ].filter((e) => !parentId && e.insert.startsWith(q));
    return [...people, ...everyone];
  }, [mention, users, parentId]);

  const updateMention = (value: string, caret: number) => {
    const before = value.slice(0, caret);
    const match = /(^|\s)@([\w .'-]{0,30})$/.exec(before);
    if (match && !match[2].includes("  ")) setMention({ query: match[2], start: caret - match[2].length - 1, index: 0 });
    else setMention(null);
  };

  const insertAt = (start: number, end: number, insert: string) => {
    const next = text.slice(0, start) + insert + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      box.current?.focus();
      const pos = start + insert.length;
      box.current?.setSelectionRange(pos, pos);
    });
  };

  const pickMention = (insert: string) => {
    if (!mention || !box.current) return;
    insertAt(mention.start, box.current.selectionStart, `@${insert} `);
    setMention(null);
  };

  const wrap = (mark: string) => {
    const el = box.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = text.slice(s, e) || (mark === "```" ? "code" : "text");
    const open = mark === "```" ? "```\n" : mark;
    const close = mark === "```" ? "\n```" : mark;
    const next = text.slice(0, s) + open + selected + close + text.slice(e);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + open.length, s + open.length + selected.length);
    });
  };

  const signalTyping = () => {
    const now = Date.now();
    if (now - lastTyping.current < 3000) return;
    lastTyping.current = now;
    api.sendTyping(channelId, parentId).catch(() => {});
  };

  const addFiles = (files: FileList | File[]) => {
    for (const file of Array.from(files).slice(0, 10 - uploads.length)) {
      const key = `${file.name}-${file.size}-${Math.random()}`;
      const preview = isImage(file.type) ? URL.createObjectURL(file) : undefined;
      setUploads((list) => [...list, { key, name: file.name, size: file.size, type: file.type, preview }]);
      if (file.size > 10 * 1024 * 1024) {
        setUploads((list) => list.map((u) => (u.key === key ? { ...u, error: "Over 10 MB" } : u)));
        continue;
      }
      api.uploadConnectFile(file).then(
        (f) => setUploads((list) => list.map((u) => (u.key === key ? { ...u, id: f.id } : u))),
        (err) => setUploads((list) => list.map((u) => (u.key === key ? { ...u, error: err instanceof Error ? err.message : "Upload failed" } : u))),
      );
    }
  };

  const uploading = uploads.some((u) => !u.id && !u.error);
  const ready = uploads.filter((u) => u.id);
  const canSend = !sending && !uploading && !disabled && (text.trim().length > 0 || ready.length > 0);

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      const message = await api.postMessage(channelId, {
        body: textToTokens(text.trim(), users),
        parentId,
        alsoInChannel: parentId ? alsoInChannel : undefined,
        attachmentIds: ready.map((u) => u.id!),
      });
      uploads.forEach((u) => u.preview && URL.revokeObjectURL(u.preview));
      setText("");
      setUploads([]);
      setAlsoInChannel(false);
      onSent?.(message);
      box.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the message");
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mention && suggestions.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const delta = e.key === "ArrowDown" ? 1 : -1;
        setMention({ ...mention, index: (mention.index + delta + suggestions.length) % suggestions.length });
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pickMention(suggestions[mention.index].insert);
        return;
      }
      if (e.key === "Escape") {
        setMention(null);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
      return;
    }
    if (e.key === "ArrowUp" && !text && onEditLast) {
      e.preventDefault();
      onEditLast();
    }
    if ((e.ctrlKey || e.metaKey) && ["b", "i"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      wrap(e.key.toLowerCase() === "b" ? "*" : "_");
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (e.clipboardData.files.length) {
      e.preventDefault();
      addFiles(e.clipboardData.files);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  };

  if (disabled) {
    return <div className="m-3 rounded-xl border border-border bg-surface px-4 py-3 text-center text-sm text-ink-muted">{disabled}</div>;
  }

  return (
    <div
      className="relative px-3 pt-1 pb-3"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      {mention && suggestions.length > 0 && (
        <ul className="absolute right-3 bottom-full left-3 z-30 mb-1 overflow-hidden rounded-xl border border-border bg-white py-1 shadow-lg">
          {suggestions.map((s, i) => (
            <li key={s.key}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickMention(s.insert);
                }}
                className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm", i === mention.index ? "bg-surface" : "hover:bg-surface")}
              >
                {s.user ? (
                  <PresenceAvatar user={s.user} name={s.user.name} />
                ) : (
                  <span className="grid size-6 place-items-center rounded-full bg-amber-100 text-amber-800">
                    <AtSign className="size-3.5" aria-hidden />
                  </span>
                )}
                <span className="text-ink">{s.label}</span>
                {s.user?.id === meId && <span className="text-xs text-ink-subtle">(you)</span>}
                <span className="ml-auto truncate text-xs text-ink-subtle">{s.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={cn("rounded-xl border bg-white transition-colors focus-within:border-ink/30", dragging ? "border-brand-purple bg-brand-purple-soft/30" : "border-border")}>
        {uploads.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-border p-2">
            {uploads.map((u) => (
              <div key={u.key} className={cn("relative flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs", u.error ? "border-red-200 bg-red-50" : "border-border bg-surface")}>
                {u.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={u.preview} alt="" className="size-8 rounded object-cover" />
                ) : (
                  <FileIcon className="size-4 text-ink-muted" aria-hidden />
                )}
                <div className="max-w-40">
                  <p className="truncate text-ink">{u.name}</p>
                  <p className={u.error ? "text-red-600" : "text-ink-subtle"}>{u.error ?? (u.id ? fileSize(u.size) : "Uploading…")}</p>
                </div>
                {!u.id && !u.error && <Loader2 className="size-3.5 animate-spin text-ink-muted" aria-hidden />}
                <button
                  type="button"
                  aria-label={`Remove ${u.name}`}
                  onClick={() => setUploads((list) => list.filter((x) => x.key !== u.key))}
                  className="rounded p-0.5 text-ink-muted hover:bg-white hover:text-ink"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={box}
          rows={1}
          value={text}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={4000}
          onChange={(e) => {
            setText(e.target.value);
            updateMention(e.target.value, e.target.selectionStart);
            if (e.target.value) signalTyping();
          }}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={() => setTimeout(() => setMention(null), 150)}
          className="block max-h-56 min-h-11 w-full resize-none bg-transparent px-3 pt-3 pb-1 text-sm text-ink outline-none placeholder:text-ink-subtle"
        />

        <div className="flex items-center gap-0.5 px-2 pb-2">
          <ToolButton label="Bold (Ctrl+B)" onClick={() => wrap("*")}>
            <Bold />
          </ToolButton>
          <ToolButton label="Italic (Ctrl+I)" onClick={() => wrap("_")}>
            <Italic />
          </ToolButton>
          <ToolButton label="Strikethrough" onClick={() => wrap("~")}>
            <Strikethrough />
          </ToolButton>
          <ToolButton label="Code" onClick={() => wrap(text.includes("\n") ? "```" : "`")}>
            <Code />
          </ToolButton>
          <span className="mx-1 h-4 w-px bg-border" />
          <ToolButton label="Attach files" onClick={() => fileInput.current?.click()}>
            <Paperclip />
          </ToolButton>
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <Popover
            open={emojiOpen}
            onOpenChange={setEmojiOpen}
            trigger={
              <ToolButton label="Emoji" onClick={() => setEmojiOpen((o) => !o)}>
                <Smile />
              </ToolButton>
            }
          >
            <EmojiGrid
              onPick={(emoji) => {
                const el = box.current;
                const s = el?.selectionStart ?? text.length;
                const e = el?.selectionEnd ?? text.length;
                insertAt(s, e, emoji);
                setEmojiOpen(false);
              }}
            />
          </Popover>
          <ToolButton
            label="Mention someone"
            onClick={() => {
              const el = box.current;
              const s = el?.selectionStart ?? text.length;
              const needsSpace = s > 0 && !/\s/.test(text[s - 1]);
              insertAt(s, el?.selectionEnd ?? s, needsSpace ? " @" : "@");
              setMention({ query: "", start: s + (needsSpace ? 1 : 0), index: 0 });
            }}
          >
            <AtSign />
          </ToolButton>

          {parentId && channelName !== undefined && (
            <label className="ml-2 flex cursor-pointer items-center gap-1.5 text-xs text-ink-muted">
              <Checkbox checked={alsoInChannel} onCheckedChange={(v) => setAlsoInChannel(!!v)} />
              Also send to {channelName ? `#${channelName}` : "the conversation"}
            </label>
          )}

          <Button size="icon-sm" className="ml-auto rounded-lg" disabled={!canSend} onClick={send} aria-label="Send message">
            {sending ? <Loader2 className="animate-spin" /> : <SendHorizonal />}
          </Button>
        </div>
      </div>

      <div className="flex min-h-4 items-center justify-between px-1 pt-1 text-[11px] text-ink-subtle">
        {error ? (
          <span role="alert" className="text-red-600">
            {error}
          </span>
        ) : (
          <span>
            <b>Enter</b> to send · <b>Shift + Enter</b> for a new line{onEditLast ? " · ↑ to edit your last message" : ""}
          </span>
        )}
      </div>
    </div>
  );
}

function ToolButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" variant="ghost" size="icon-xs" aria-label={label} title={label} onClick={onClick} className="text-ink-muted hover:text-ink">
      {children}
    </Button>
  );
}

/** Inline editor for an existing message. */
export function MessageEditor({ initial, users, onSave, onCancel }: { initial: string; users: UserMap; onSave: (body: string) => Promise<void>; onCancel: () => void }) {
  const [text, setText] = useState(() => tokensToText(initial, users));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!text.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(textToTokens(text.trim(), users));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save");
      setSaving(false);
    }
  };
  return (
    <div className="mt-1 space-y-2">
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            save();
          }
          if (e.key === "Escape") onCancel();
        }}
        rows={Math.min(8, text.split("\n").length + 1)}
        maxLength={4000}
        className="w-full resize-none rounded-lg border border-border bg-white px-3 py-2 text-sm outline-none focus:border-ink/30"
      />
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" onClick={save} disabled={saving || !text.trim()}>
          {saving && <Loader2 className="animate-spin" />} Save
        </Button>
        <span className="text-[11px] text-ink-subtle">Escape to cancel · Enter to save</span>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </div>
    </div>
  );
}
