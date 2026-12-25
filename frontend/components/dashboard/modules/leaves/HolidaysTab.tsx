"use client";

import { CalendarPlus, Flag, Loader2, Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { FormField } from "@/components/dashboard/common/FormField";
import { RowActions } from "@/components/dashboard/common/RowActions";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { ApiError, api } from "@/lib/api";
import { localToday, longDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Holiday, HolidayChange, HolidayInput } from "@/types/leaves";

// The same date every year. Festivals move with the calendar, so HR adds those.
const NATIONAL: { day: string; name: string }[] = [
  { day: "01-26", name: "Republic Day" },
  { day: "08-15", name: "Independence Day" },
  { day: "10-02", name: "Gandhi Jayanti" },
];

const describe = (message: string, { leavesChanged: n }: HolidayChange) =>
  n ? `${message} ${n} leave request${n === 1 ? " that covers" : "s that cover"} the date ${n === 1 ? "was" : "were"} updated.` : message;

/** The organization's holidays for a year. Everyone sees them; HR keeps the list. Remount (key) to change year. */
export function HolidaysTab({ year, onChanged }: { year: number; onChanged: (message: string) => void }) {
  const { data, error, reload } = useApiData(() => api.holidays(year));
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [removing, setRemoving] = useState<Holiday | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
        {error}
      </p>
    );
  }

  const holidays = data?.holidays ?? [];
  const canManage = data?.canManage ?? false;
  const today = localToday();
  const taken = new Set(holidays.map((h) => h.date));
  const missing = NATIONAL.map((n) => ({ date: `${year}-${n.day}`, name: n.name })).filter((h) => !taken.has(h.date));

  const done = (message: string, change: HolidayChange) => {
    reload();
    onChanged(describe(message, change));
  };

  const addNational = async () => {
    setAdding(true);
    setAddError(null);
    try {
      done(`${missing.length} national holiday${missing.length === 1 ? "" : "s"} added.`, await api.addHolidays(missing));
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setAdding(false);
    }
  };

  return (
    <SectionCard
      title={`Holidays in ${year}`}
      description="Paid days off for everyone. They don't use up leave and never count as absent."
      action={
        canManage &&
        missing.length > 0 && (
          <Button size="sm" variant="outline" disabled={adding} onClick={addNational}>
            {adding ? <Loader2 className="animate-spin" aria-hidden /> : <Flag />} Add India&apos;s national holidays
          </Button>
        )
      }
    >
      <div className="grid gap-4">
        {canManage && (
          <HolidayForm
            key={year}
            idPrefix="new-holiday"
            year={year}
            submitLabel="Add holiday"
            onSubmit={async (holiday) => done(`${holiday.name} added.`, await api.addHolidays([holiday]))}
          />
        )}
        {addError && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {addError}
          </p>
        )}

        {!data ? (
          <Skeleton className="h-24 w-full" />
        ) : !holidays.length ? (
          <p className="py-6 text-center text-sm text-ink-subtle">
            {canManage
              ? `No holidays in ${year} yet. Until you add them, public holidays count as working days in attendance, leave and payroll.`
              : `HR hasn't added any holidays for ${year} yet.`}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {holidays.map((h) => (
              <li key={h.id} className={cn("flex items-center gap-3 py-2.5", h.date < today && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{h.name}</p>
                  <p className="text-xs text-ink-muted">
                    {longDate(h.date)}
                    {h.date === today && " · today"}
                  </p>
                </div>
                {canManage && (
                  <RowActions
                    label={`Actions for ${h.name}`}
                    actions={[
                      { label: "Edit", icon: Pencil, onSelect: () => setEditing(h) },
                      { label: "Remove", icon: Trash2, destructive: true, onSelect: () => setRemoving(h) },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit holiday</DialogTitle>
            <DialogDescription>Changing the date also updates leave requests that cover it.</DialogDescription>
          </DialogHeader>
          {editing && (
            <HolidayForm
              idPrefix="edit-holiday"
              initial={editing}
              submitLabel="Save"
              onCancel={() => setEditing(null)}
              onSubmit={async (holiday) => {
                done(`${holiday.name} saved.`, await api.updateHoliday(editing.id, holiday));
                setEditing(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.name ?? "holiday"}?`}
        description="The day becomes a normal working day again: it counts in attendance, leave and payroll."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (removing) done(`${removing.name} removed.`, await api.removeHoliday(removing.id));
        }}
      />
    </SectionCard>
  );
}

type HolidayFormProps = {
  idPrefix: string;
  /** For a new holiday: the year the date starts in. */
  year?: number;
  initial?: Holiday;
  submitLabel: string;
  onCancel?: () => void;
  onSubmit: (holiday: HolidayInput) => Promise<void>;
};

function HolidayForm({ idPrefix, year, initial, submitLabel, onCancel, onSubmit }: HolidayFormProps) {
  const [date, setDate] = useState(initial?.date ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!date || name.trim().length < 2) {
      setError(date ? "Name the holiday." : "Choose the date.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSubmit({ date, name: name.trim() });
      if (!initial) {
        setDate("");
        setName("");
      }
    } catch (err) {
      const field = err instanceof ApiError ? Object.values(err.fieldErrors)[0] : null;
      setError(field ?? (err instanceof Error ? err.message : "Something went wrong"));
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <div className={cn("grid gap-3", !initial && "sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-end")}>
        <FormField id={`${idPrefix}-date`} label="Date">
          <Input
            id={`${idPrefix}-date`}
            type="date"
            value={date}
            min={year ? `${year}-01-01` : undefined}
            max={year ? `${year}-12-31` : undefined}
            onChange={(e) => setDate(e.target.value)}
          />
        </FormField>
        <FormField id={`${idPrefix}-name`} label="Holiday">
          <Input id={`${idPrefix}-name`} value={name} maxLength={80} placeholder="e.g. Diwali" onChange={(e) => setName(e.target.value)} />
        </FormField>
        {!initial && (
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <CalendarPlus />} {submitLabel}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {initial && (
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />} {submitLabel}
          </Button>
        </DialogFooter>
      )}
    </form>
  );
}
