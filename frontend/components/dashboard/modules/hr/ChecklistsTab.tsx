"use client";

import { ClipboardList, Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { Checklist, ChecklistKind, EmployeeSummary } from "@/types/hr";

import { Banner } from "../inventory/shared";
import { ChecklistCard } from "./ChecklistCard";
import { errorMessage } from "./hrOptions";

type Filter = "onboarding" | "offboarding" | "done";

export function ChecklistsTab({ canManage, onOpenEmployee }: { canManage: boolean; onOpenEmployee: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>("onboarding");
  const [lists, setLists] = useState<Checklist[] | null>(null);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const q = filter === "done" ? api.hrChecklists(undefined, "done") : api.hrChecklists(filter, "open");
    Promise.all([q, api.hrEmployees()]).then(
      ([c, e]) => {
        if (cancelled) return;
        setLists(c);
        setEmployees(e);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [filter, version]);

  const members = employees.filter((e) => e.isActive).map((e) => ({ id: e.id, name: e.name }));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs<Filter>
          value={filter}
          onChange={(f) => {
            setLists(null);
            setFilter(f);
          }}
          options={[
            { value: "onboarding", label: "Joining" },
            { value: "offboarding", label: "Leaving" },
            { value: "done", label: "Completed" },
          ]}
        />
        {canManage && (
          <Button size="sm" className="rounded-full" onClick={() => setStarting(true)}>
            <Plus /> Start a checklist
          </Button>
        )}
      </div>
      <p className="text-xs text-ink-muted">
        Tasks are copied from People → Settings when a checklist starts. Leaving checklists start automatically when you record an exit.
      </p>

      {error && <Banner tone="error">{error}</Banner>}
      {!lists ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : lists.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState
            icon={ClipboardList}
            title={filter === "done" ? "No completed checklists" : `No one is ${filter === "onboarding" ? "joining" : "leaving"} right now`}
          />
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {lists.map((c) => (
            <ChecklistCard
              key={c.id}
              checklist={c}
              members={members}
              canManage={canManage}
              onChange={(next) => setLists((ls) => ls?.map((x) => (x.id === next.id ? { ...next, user: x.user } : x)) ?? ls)}
              header={
                c.user && (
                  <button type="button" onClick={() => onOpenEmployee(c.user!.id)} className="mb-1 text-left">
                    <span className="block font-medium hover:underline">{c.user.name}</span>
                    {c.user.designation && <span className="block text-xs text-ink-subtle">{c.user.designation}</span>}
                  </button>
                )
              }
            />
          ))}
        </div>
      )}

      <StartDialog
        open={starting}
        employees={employees}
        kind={filter === "offboarding" ? "offboarding" : "onboarding"}
        onOpenChange={setStarting}
        onDone={() => setVersion((v) => v + 1)}
      />
    </div>
  );
}

function StartDialog({
  open,
  employees,
  kind: initialKind,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  employees: EmployeeSummary[];
  kind: ChecklistKind;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && <StartForm employees={employees} initialKind={initialKind} onOpenChange={onOpenChange} onDone={onDone} />}
      </DialogContent>
    </Dialog>
  );
}

function StartForm({
  employees,
  initialKind,
  onOpenChange,
  onDone,
}: {
  employees: EmployeeSummary[];
  initialKind: ChecklistKind;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const [kind, setKind] = useState<ChecklistKind>(initialKind);
  const [userId, setUserId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const eligible = employees.filter((e) =>
    kind === "onboarding" ? e.isActive && !e.onboarding && e.status !== "exited" : e.status === "notice_period" && !e.offboarding,
  );

  const submit = async () => {
    if (!userId) return setError("Choose an employee");
    setPending(true);
    setError(null);
    try {
      await api.startChecklist(userId, kind);
      onDone();
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Start a checklist</DialogTitle>
        <DialogDescription>
          Joining needs a joining date; leaving needs an exit recorded on the employee (which usually starts it for you).
        </DialogDescription>
      </DialogHeader>
      <FormField id="st-kind" label="Checklist">
        <SelectField
          id="st-kind"
          value={kind}
          onChange={(k) => {
            setKind(k);
            setUserId("");
          }}
          options={[
            { value: "onboarding", label: "Joining (onboarding)" },
            { value: "offboarding", label: "Leaving (offboarding)" },
          ]}
        />
      </FormField>
      <FormField id="st-emp" label="Employee" hint={eligible.length ? undefined : kind === "offboarding" ? "No one is serving notice without a checklist" : "Everyone already has one"}>
        <SelectField
          id="st-emp"
          value={userId}
          onChange={setUserId}
          placeholder="Choose an employee"
          options={eligible.map((e) => ({ value: e.id, label: `${e.name}${e.dateOfJoining && kind === "onboarding" ? "" : kind === "onboarding" ? " (no joining date)" : ""}` }))}
        />
      </FormField>
      {error && <Banner tone="error">{error}</Banner>}
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={pending || !userId}>
          Start
        </Button>
      </DialogFooter>
    </div>
  );
}
