"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Checklist, Ref, TaskOwner } from "@/types/hr";

import { OWNERS, OWNER_LABEL, errorMessage, fmtDate, todayIso } from "./hrOptions";

type Props = {
  checklist: Checklist;
  members: Ref[];
  canManage: boolean;
  onChange: (c: Checklist) => void;
  onDelete?: () => void;
  /** Show whose checklist it is (on the Joining & leaving tab). */
  header?: React.ReactNode;
};

const UNASSIGNED = "";

export function ChecklistCard({ checklist: c, members, canManage, onChange, onDelete, header }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState<TaskOwner>("hr");
  const today = todayIso();

  const run = async (key: string, fn: () => Promise<Checklist>) => {
    setBusy(key);
    setError(null);
    try {
      onChange(await fn());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const memberOptions = [{ value: UNASSIGNED, label: "Unassigned" }, ...members.map((m) => ({ value: m.id, label: m.name }))];
  const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;

  return (
    <div className="grid gap-3 rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {header}
          <p className="text-sm font-medium">
            {c.kind === "onboarding" ? "Onboarding" : "Offboarding"} · {c.done}/{c.total} done
          </p>
          <p className="text-xs text-ink-subtle">
            {c.kind === "onboarding" ? "Joining" : "Last working day"} {fmtDate(c.anchorDate)}
            {c.completedAt ? ` · completed ${new Date(c.completedAt).toLocaleDateString("en-IN")}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {c.completedAt ? <StatusPill tone="success" label="Complete" /> : <StatusPill tone="info" label={`${pct}%`} />}
          {canManage && onDelete && (
            <Button variant="ghost" size="icon-sm" aria-label="Delete checklist" onClick={onDelete}>
              <Trash2 />
            </Button>
          )}
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface">
        <div className="h-full rounded-full bg-brand-purple transition-all" style={{ width: `${pct}%` }} />
      </div>

      <ul className="grid gap-1">
        {c.tasks.map((t) => {
          const overdue = !t.doneAt && !!t.dueDate && t.dueDate < today;
          return (
            <li key={t.id} className="group grid grid-cols-[auto_1fr] items-start gap-x-2.5 rounded-lg px-1.5 py-1.5 hover:bg-surface/60 sm:grid-cols-[auto_1fr_auto]">
              <Checkbox
                className="mt-0.5"
                checked={!!t.doneAt}
                disabled={!canManage || busy === t.id}
                aria-label={`Mark “${t.title}” ${t.doneAt ? "not done" : "done"}`}
                onCheckedChange={(on) => void run(t.id, () => api.updateChecklistTask(t.id, { done: !!on }))}
              />
              <div className="min-w-0">
                <p className={cn("text-sm", t.doneAt && "text-ink-subtle line-through")}>{t.title}</p>
                <p className="text-xs text-ink-subtle">
                  <span className="rounded bg-surface px-1">{OWNER_LABEL[t.owner as TaskOwner] ?? t.owner}</span>
                  {t.dueDate && <span className={overdue ? " text-red-600" : ""}> · due {fmtDate(t.dueDate)}</span>}
                  {t.doneAt && t.doneBy && ` · done by ${t.doneBy.name}`}
                </p>
              </div>
              <div className="col-span-2 flex items-center gap-1 pl-7 sm:col-span-1 sm:pl-0">
                {canManage ? (
                  <>
                    <SelectField
                      aria-label="Assigned to"
                      className="h-7 w-36 text-xs"
                      value={t.assignee?.id ?? UNASSIGNED}
                      onChange={(id) => void run(t.id, () => api.updateChecklistTask(t.id, { assigneeId: id || null }))}
                      options={memberOptions}
                    />
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Remove “${t.title}”`}
                      className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                      onClick={() => void run(t.id, () => api.deleteChecklistTask(t.id))}
                    >
                      <Trash2 />
                    </Button>
                  </>
                ) : (
                  <span className="text-xs text-ink-muted">{t.assignee?.name ?? "Unassigned"}</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {canManage && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            void run("add", () => api.addChecklistTask(c.id, { title: title.trim(), owner })).then(() => setTitle(""));
          }}
        >
          <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" className="h-8 min-w-48 flex-1" />
          <SelectField aria-label="Owner" className="h-8 w-32" value={owner} onChange={setOwner} options={OWNERS} />
          <Button type="submit" size="sm" variant="outline" disabled={!title.trim() || busy === "add"}>
            <Plus /> Add
          </Button>
        </form>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
