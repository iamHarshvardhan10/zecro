"use client";

import { Hash, Loader2, Lock } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

import { STATUS_PRESETS, clock } from "./connectFormat";
import { EmojiGrid, Popover } from "./connectUi";
import { PeoplePicker } from "./PeoplePicker";
import { useWorkspace } from "./workspace";

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");
const slug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/^#/, "")
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-");

export function CreateChannelDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const ws = useWorkspace();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [kind, setKind] = useState<"public" | "private">("public");
  const [members, setMembers] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setStep(1);
    setName("");
    setTopic("");
    setKind("public");
    setMembers([]);
    setError(null);
  };

  const create = async () => {
    setPending(true);
    setError(null);
    try {
      const channel = await api.createChannel({ name, kind, topic: topic || undefined, memberIds: members });
      ws.refresh();
      ws.go({ type: "channel", id: channel.id });
      onOpenChange(false);
      reset();
    } catch (err) {
      setError(errorText(err));
      setStep(1);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{step === 1 ? "Create a channel" : `Add people to #${slug(name)}`}</DialogTitle>
          <DialogDescription>
            {step === 1 ? "Channels are where your team talks about a project, a topic or a team." : "Optional: you can add people later too."}
          </DialogDescription>
        </DialogHeader>

        {step === 1 ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-channel-name">Name</Label>
              <div className="relative">
                <Hash className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-subtle" />
                <Input id="new-channel-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. website-redesign" maxLength={80} className="pl-8" />
              </div>
              {name && slug(name) !== name && <p className="text-xs text-ink-subtle">Will be created as #{slug(name)}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-channel-topic">Topic (optional)</Label>
              <Input id="new-channel-topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="What's it about?" maxLength={250} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["public", "private"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={cn("rounded-xl border p-3 text-left", kind === k ? "border-ink bg-surface" : "border-border hover:bg-surface/60")}
                >
                  <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                    {k === "public" ? <Hash className="size-4" /> : <Lock className="size-4" />}
                    {k === "public" ? "Public" : "Private"}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">{k === "public" ? "Anyone in the organization can find and join" : "Only people you invite can see it"}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <PeoplePicker users={ws.users} meId={ws.meId} selected={members} onChange={setMembers} />
        )}

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <DialogFooter>
          {step === 1 ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button disabled={slug(name).length < 2} onClick={() => setStep(2)}>
                Next
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button onClick={create} disabled={pending}>
                {pending && <Loader2 className="animate-spin" />}
                {members.length ? `Create with ${members.length} ${members.length === 1 ? "person" : "people"}` : "Create"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NewMessageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const ws = useWorkspace();
  const [people, setPeople] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setPending(true);
    setError(null);
    try {
      await ws.openDirect(people);
      onOpenChange(false);
      setPeople([]);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>Message one person, or up to 8 people as a group. Only they can see it.</DialogDescription>
        </DialogHeader>
        <PeoplePicker users={ws.users} meId={ws.meId} selected={people} onChange={setPeople} max={8} />
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={start} disabled={!people.length || pending}>
            {pending && <Loader2 className="animate-spin" />} Open conversation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const CLEAR_AFTER = [
  { label: "Don't clear", hours: 0 },
  { label: "30 minutes", hours: 0.5 },
  { label: "1 hour", hours: 1 },
  { label: "4 hours", hours: 4 },
  { label: "Today", hours: -1 },
  { label: "This week", hours: -7 },
];

/** Hours → an ISO time; -1 = end of today, -7 = end of this week, 0 = never. */
function untilFrom(hours: number) {
  if (!hours) return null;
  const d = new Date();
  if (hours > 0) return new Date(d.getTime() + hours * 3600000).toISOString();
  d.setHours(23, 59, 59, 0);
  if (hours === -7) d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return d.toISOString();
}

export function StatusDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const ws = useWorkspace();
  const current = ws.me?.status;
  const [emoji, setEmoji] = useState(current?.emoji ?? "💬");
  const [text, setText] = useState(current?.text ?? "");
  const [clearAfter, setClearAfter] = useState(0);
  const [dnd, setDnd] = useState(0);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (clear = false) => {
    setPending(true);
    setError(null);
    try {
      await api.setConnectStatus(
        clear
          ? { statusEmoji: null, statusText: null, statusUntil: null, dndUntil: null }
          : {
              statusEmoji: text ? emoji : null,
              statusText: text || null,
              statusUntil: text ? untilFrom(clearAfter) : null,
              // "Off / resume" clears a pause.
              dndUntil: dnd ? untilFrom(dnd) : null,
            },
      );
      onOpenChange(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Set a status</DialogTitle>
          <DialogDescription>Let people know what you&apos;re up to. It shows next to your name.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex gap-2">
            <Popover
              open={emojiOpen}
              onOpenChange={setEmojiOpen}
              side="bottom"
              trigger={
                <Button variant="outline" size="icon" aria-label="Choose emoji" onClick={() => setEmojiOpen((o) => !o)} className="text-lg">
                  {emoji}
                </Button>
              }
            >
              <EmojiGrid
                onPick={(e) => {
                  setEmoji(e);
                  setEmojiOpen(false);
                }}
              />
            </Popover>
            <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="What's your status?" maxLength={100} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_PRESETS.map((p) => (
              <button
                key={p.text}
                type="button"
                onClick={() => {
                  setEmoji(p.emoji);
                  setText(p.text);
                  setClearAfter(p.hours);
                }}
                className="rounded-full border border-border px-2.5 py-1 text-xs hover:bg-surface"
              >
                {p.emoji} {p.text}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-ink-muted">
              Clear after
              <select value={clearAfter} onChange={(e) => setClearAfter(Number(e.target.value))} className="block h-9 w-full rounded-md border border-border bg-white px-2 text-sm text-ink">
                {CLEAR_AFTER.map((c) => (
                  <option key={c.label} value={c.hours}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-ink-muted">
              Pause notifications
              <select value={dnd} onChange={(e) => setDnd(Number(e.target.value))} className="block h-9 w-full rounded-md border border-border bg-white px-2 text-sm text-ink">
                <option value={0}>{current?.dndUntil ? `Paused until ${clock(current.dndUntil)} (resume)` : "Off"}</option>
                <option value={0.5}>30 minutes</option>
                <option value={1}>1 hour</option>
                <option value={2}>2 hours</option>
                <option value={-1}>Until tomorrow</option>
              </select>
            </label>
          </div>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <DialogFooter>
          {(current?.text || current?.dndUntil) && (
            <Button variant="ghost" onClick={() => save(true)} disabled={pending} className="mr-auto">
              Clear status
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save()} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
