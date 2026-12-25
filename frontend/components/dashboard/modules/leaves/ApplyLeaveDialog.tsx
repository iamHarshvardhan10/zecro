"use client";

import { Loader2, Send } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api";
import { localToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { HalfDayPeriod, LeaveApplyResult, LeaveBalance, LeaveDuration, LeaveType } from "@/types/leaves";
import type { WeeklyOff } from "@/types/payroll";

import { HALF_DAY_OPTIONS, LEAVE_TYPES, WORK_WEEK_LABEL, countWorkingDays, formatDays } from "./leaveOptions";

type ApplyLeaveDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  balance: LeaveBalance;
  /** The member's weekly off: which days the request counts. */
  weeklyOff: WeeklyOff;
  /** ISO dates that don't need leave. */
  holidays: string[];
  onApplied: (result: LeaveApplyResult) => void;
};

export function ApplyLeaveDialog(props: ApplyLeaveDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">{props.open && <ApplyLeaveForm {...props} />}</DialogContent>
    </Dialog>
  );
}

function ApplyLeaveForm({ onOpenChange, balance, weeklyOff, holidays, onApplied }: ApplyLeaveDialogProps) {
  const week = WORK_WEEK_LABEL[weeklyOff] ?? WORK_WEEK_LABEL.sat_sun;
  const today = localToday();
  const [type, setType] = useState<LeaveType>("vacation");
  const [duration, setDuration] = useState<LeaveDuration>("full_day");
  const [halfDayPeriod, setHalfDayPeriod] = useState<HalfDayPeriod>("first_half");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const halfDay = duration === "half_day";
  const days = halfDay
    ? countWorkingDays(from, from, weeklyOff, holidays)
      ? 0.5
      : 0
    : countWorkingDays(from, to, weeklyOff, holidays);
  const onHoliday = holidays.some((h) => h >= from && h <= (halfDay ? from : to));
  const tooMany = days > balance.available;
  const yearMismatch = !halfDay && from.slice(0, 4) !== to.slice(0, 4);
  // The balance shown is for the year on the page; a request for another year is checked by the server.
  const sameYear = Number(from.slice(0, 4)) === balance.year;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (reason.trim().length < 3) {
      setErrors({ reason: "Write a reason for the leave" });
      return;
    }
    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      onApplied(
        await api.applyLeave({
          type,
          duration,
          halfDayPeriod: halfDay ? halfDayPeriod : null,
          from,
          to: halfDay ? null : to,
          reason: reason.trim(),
        }),
      );
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Apply for leave</DialogTitle>
        <DialogDescription>
          Your request is emailed to HR, managers and the owner. Approved days come off your leave for the year.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="leave-type" label="Type of leave">
          <SelectField<LeaveType> id="leave-type" value={type} onChange={setType} options={LEAVE_TYPES} />
        </FormField>

        <FormField id="leave-duration" label="Duration">
          <div role="radiogroup" aria-label="Duration" className="grid h-9 grid-cols-2 rounded-lg bg-surface p-0.5 text-xs">
            {(
              [
                ["full_day", "Full day(s)"],
                ["half_day", "Half day"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={duration === value}
                onClick={() => setDuration(value)}
                className={cn(
                  "rounded-md transition-colors",
                  duration === value ? "bg-white font-medium text-ink shadow-xs" : "text-ink-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </FormField>

        <FormField id="leave-from" label={halfDay ? "Date" : "First day"} error={errors.from}>
          <Input
            id="leave-from"
            type="date"
            value={from}
            onChange={(e) => {
              const next = e.target.value;
              if (!next) return;
              setFrom(next);
              if (to < next) setTo(next);
            }}
          />
        </FormField>

        {halfDay ? (
          <FormField id="leave-half" label="Which half" error={errors.halfDayPeriod}>
            <SelectField<HalfDayPeriod> id="leave-half" value={halfDayPeriod} onChange={setHalfDayPeriod} options={HALF_DAY_OPTIONS} />
          </FormField>
        ) : (
          <FormField id="leave-to" label="Last day" error={errors.to}>
            <Input id="leave-to" type="date" min={from} value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
          </FormField>
        )}

        <FormField id="leave-reason" label="Reason" error={errors.reason} className="sm:col-span-2">
          <Textarea
            id="leave-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="e.g. Family function in my hometown"
            aria-invalid={!!errors.reason}
          />
        </FormField>
      </div>

      {/* What this request costs against the balance. */}
      <div
        className={cn(
          "rounded-lg px-3 py-2 text-sm",
          days === 0 || yearMismatch || (sameYear && tooMany) ? "bg-red-50 text-red-700" : "bg-surface text-ink-muted",
        )}
      >
        {yearMismatch
          ? "A request must stay within one calendar year. Split it into two requests."
          : days === 0
            ? `These dates fall on your weekly off${onHoliday ? " or a holiday" : ""}. Choose at least one working day (${week}).`
            : sameYear
              ? tooMany
                ? `This needs ${formatDays(days)} but you have only ${formatDays(balance.available)} left for ${balance.year}.`
                : `This uses ${formatDays(days)}. You have ${formatDays(balance.available)} left for ${balance.year}.`
              : `This uses ${formatDays(days)} of your ${from.slice(0, 4)} leave.`}
        {!halfDay && days > 0 && !yearMismatch && <span className="block text-xs">Only your working days count ({week}){onHoliday ? "; holidays don’t use leave" : ""}.</span>}
      </div>

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {formError}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || days === 0 || yearMismatch || (sameYear && tooMany)}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send />} Send request
        </Button>
      </DialogFooter>
    </form>
  );
}
