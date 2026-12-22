"use client";

import { Check, Loader2, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";

import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Activity, ActivityType, CrmMember } from "@/types/crm";

import { Banner } from "../inventory/shared";
import { ACTIVITY_META, ACTIVITY_TYPES, dueLabel, errorMessage, fmtWhen, localToIso, tomorrowAt10 } from "./crmOptions";

type Props = {
  activities: Activity[];
  target: { clientId?: string; dealId?: string };
  members: CrmMember[];
  canManage: boolean;
  onChange: () => void;
};

/** Log of calls, meetings, emails and notes on a client or deal, with follow-ups to do. */
export function ActivityPanel({ activities, target, members, canManage, onChange }: Props) {
  const session = useSession();
  const [type, setType] = useState<ActivityType>("call");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [followUp, setFollowUp] = useState(false);
  const [dueAt, setDueAt] = useState(tomorrowAt10());
  const [assigneeId, setAssigneeId] = useState(session.user.id);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = activities.filter((a) => !a.doneAt && a.dueAt).sort((a, b) => a.dueAt!.localeCompare(b.dueAt!));
  const history = activities.filter((a) => a.doneAt);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return setError(followUp ? "Write what needs doing" : "Write what it was about");
    setPending(true);
    setError(null);
    try {
      await api.createActivity({
        type: followUp && type === "note" ? "task" : type,
        subject: subject.trim(),
        body: body.trim() || null,
        ...target,
        ...(followUp ? { dueAt: localToIso(dueAt), assigneeId } : {}),
      });
      setSubject("");
      setBody("");
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await fn();
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const row = (a: Activity) => {
    const Icon = ACTIVITY_META[a.type].icon;
    return (
      <li key={a.id} className="group flex gap-3 py-2.5">
        <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full", a.doneAt ? "bg-surface text-ink-muted" : "bg-brand-purple-soft text-[#6b3fa0]")}>
          <Icon className="size-3.5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <span className="font-medium">{a.subject}</span>
            {!a.doneAt && a.dueAt && <StatusPill className="ml-2" tone={a.overdue ? "danger" : "warning"} label={dueLabel(a.dueAt)} />}
          </p>
          {a.body && <p className="whitespace-pre-line text-sm text-ink-muted">{a.body}</p>}
          <p className="text-xs text-ink-subtle">
            {ACTIVITY_META[a.type].label}
            {a.deal && !target.dealId ? ` · ${a.deal.title}` : ""}
            {!a.doneAt && a.assignee ? ` · for ${a.assignee.name}` : ""}
            {a.doneAt ? ` · ${fmtWhen(a.doneAt)}` : ""}
            {a.createdBy ? ` · by ${a.createdBy.name}` : ""}
          </p>
        </div>
        {canManage && (
          <div className="flex shrink-0 items-start gap-1">
            {!a.doneAt && a.dueAt ? (
              <Button size="sm" variant="outline" disabled={busy === a.id} onClick={() => void act(a.id, () => api.updateActivity(a.id, { done: true }))}>
                {busy === a.id ? <Loader2 className="animate-spin" /> : <Check />} Done
              </Button>
            ) : (
              a.dueAt && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Not done"
                  className="opacity-0 group-hover:opacity-100"
                  onClick={() => void act(a.id, () => api.updateActivity(a.id, { done: false }))}
                >
                  <Undo2 />
                </Button>
              )
            )}
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Delete"
              className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
              onClick={() => void act(a.id, () => api.deleteActivity(a.id))}
            >
              <Trash2 />
            </Button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="grid gap-4">
      {canManage && (
        <form onSubmit={submit} className="grid gap-2 rounded-xl border border-border p-3">
          <div className="flex flex-wrap gap-1">
            {ACTIVITY_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setType(t.value)}
                aria-pressed={type === t.value}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition-colors",
                  type === t.value ? "bg-ink text-white" : "bg-surface text-ink-muted hover:text-ink",
                )}
              >
                <t.icon className="size-3.5" /> {t.label}
              </button>
            ))}
          </div>
          <Input
            value={subject}
            maxLength={200}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={followUp ? "What needs doing, e.g. Send the revised quote" : "What happened, e.g. Discussed scope and timeline"}
          />
          <Textarea rows={2} value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} placeholder="Details (optional)" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={followUp} onCheckedChange={setFollowUp} /> Follow-up to do
            </label>
            {followUp && (
              <div className="flex flex-wrap gap-2">
                <Input type="datetime-local" aria-label="Due" className="h-8 w-48" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
                <SelectField aria-label="For" className="h-8 w-40" value={assigneeId} onChange={setAssigneeId} options={members.map((m) => ({ value: m.id, label: m.name }))} />
              </div>
            )}
            <Button type="submit" size="sm" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {followUp ? "Add follow-up" : "Log it"}
            </Button>
          </div>
        </form>
      )}
      {error && <Banner tone="error">{error}</Banner>}

      {open.length > 0 && (
        <section>
          <h4 className="text-xs font-medium text-ink-muted">To do</h4>
          <ul className="divide-y divide-border">{open.map(row)}</ul>
        </section>
      )}
      <section>
        <h4 className="text-xs font-medium text-ink-muted">History</h4>
        {history.length === 0 ? (
          <p className="py-3 text-xs text-ink-subtle">Nothing logged yet. Log calls, meetings and emails so anyone can pick up where you left off.</p>
        ) : (
          <ul className="divide-y divide-border">{history.map(row)}</ul>
        )}
      </section>
    </div>
  );
}
