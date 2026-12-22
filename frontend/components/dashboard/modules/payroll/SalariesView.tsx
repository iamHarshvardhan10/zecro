"use client";

import { Loader2, Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApiData } from "@/hooks/useApiData";
import { ApiError, api } from "@/lib/api";
import type { MemberRules, PayrollSettings, SalaryComponent, SalaryRow, WeeklyOff } from "@/types/payroll";

import { Banner } from "./PayrollRunView";
import { WEEKLY_OFF_OPTIONS, WEEKLY_OFF_SHORT, errorMessage, inr } from "./payrollOptions";

const ORG = "org";
type Toggle = typeof ORG | "on" | "off";
const toToggle = (v: boolean | null): Toggle => (v == null ? ORG : v ? "on" : "off");
const fromToggle = (t: Toggle) => (t === ORG ? null : t === "on");

/** Short labels for the rules a member has that differ from the organization's. */
const customRules = (rules: MemberRules | undefined) => {
  if (!rules) return [];
  const out: string[] = [];
  if (rules.weeklyOff) out.push(WEEKLY_OFF_SHORT[rules.weeklyOff]);
  if (rules.countAbsences != null) out.push(rules.countAbsences ? "Absences deducted" : "No absence deduction");
  if (rules.halfDayHours != null) out.push(`Short day < ${rules.halfDayHours}h`);
  if (rules.sandwichRule != null) out.push(rules.sandwichRule ? "Sandwich rule" : "No sandwich rule");
  return out;
};

const load = () => Promise.all([api.salaries(), api.payrollSettings()]);

export function SalariesView({ canManage }: { canManage: boolean }) {
  const { data, error, reload } = useApiData(load);
  const [editing, setEditing] = useState<SalaryRow | null>(null);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-72 rounded-2xl" />;
  const [rows, settings] = data;

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">
        Monthly amounts for each salary component. They are used every month until you change them, so a salary that
        stays the same needs no work; loss of pay is worked out each month on top.
      </p>
      <div className="overflow-hidden rounded-2xl border border-border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead className="hidden md:table-cell">Employee ID</TableHead>
              <TableHead className="hidden lg:table-cell">Payroll rules</TableHead>
              <TableHead className="text-right">Gross / month</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Deductions</TableHead>
              <TableHead className="text-right">Net (no loss of pay)</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.member.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <UserAvatar name={row.member.name} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{row.member.name}</p>
                      <p className="truncate text-xs text-ink-subtle">
                        {[row.member.designation, row.member.department].filter(Boolean).join(" · ") || row.member.email}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden md:table-cell">{row.salary?.employeeCode ?? "—"}</TableCell>
                <TableCell className="hidden lg:table-cell">
                  {customRules(row.salary?.rules).length ? (
                    <div className="flex flex-wrap gap-1">
                      {customRules(row.salary?.rules).map((label) => (
                        <span key={label} className="rounded-full bg-surface px-2 py-0.5 text-xs text-ink">
                          {label}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-ink-subtle">Organization default</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{row.monthly ? inr(row.monthly.gross) : "—"}</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">
                  {row.monthly ? inr(row.monthly.deductions) : "—"}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {row.monthly ? inr(row.monthly.net) : <span className="text-xs font-normal text-ink-subtle">Not set</span>}
                </TableCell>
                <TableCell className="text-right">
                  {canManage && (
                    <Button size="sm" variant={row.salary ? "ghost" : "outline"} onClick={() => setEditing(row)}>
                      <Pencil /> {row.salary ? "Edit" : "Set salary"}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-ink-subtle">
        Designation, department and date of joining come from each member’s profile on the Team page.
      </p>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
          {editing && (
            <SalaryForm
              row={editing}
              settings={settings}
              onDone={() => {
                setEditing(null);
                reload();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SalaryForm({ row, settings, onDone }: { row: SalaryRow; settings: PayrollSettings; onDone: () => void }) {
  const { components } = settings;
  const rules = row.salary?.rules;
  const [weeklyOff, setWeeklyOff] = useState<WeeklyOff | typeof ORG>(rules?.weeklyOff ?? ORG);
  const [countAbsences, setCountAbsences] = useState<Toggle>(toToggle(rules?.countAbsences ?? null));
  const [sandwichRule, setSandwichRule] = useState<Toggle>(toToggle(rules?.sandwichRule ?? null));
  const [halfDayHours, setHalfDayHours] = useState(rules?.halfDayHours != null ? String(rules.halfDayHours) : "");
  const orgWeeklyOff = WEEKLY_OFF_OPTIONS.find((o) => o.value === settings.weeklyOff)?.label ?? "";
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(components.map((c) => [c.key, row.salary?.amounts[c.key] != null ? String(row.salary.amounts[c.key]) : ""])),
  );
  const [employeeCode, setEmployeeCode] = useState(row.salary?.employeeCode ?? "");
  const [pan, setPan] = useState(row.salary?.pan ?? "");
  const [bankName, setBankName] = useState(row.salary?.bankName ?? "");
  const [bankAccount, setBankAccount] = useState(row.salary?.bankAccount ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const value = (key: string) => {
    const n = Number(amounts[key]);
    return Number.isFinite(n) ? n : 0;
  };
  const gross = components.filter((c) => c.type === "earning").reduce((s, c) => s + value(c.key), 0);
  const deductions = components.filter((c) => c.type === "deduction").reduce((s, c) => s + value(c.key), 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const bad = components.filter((c) => amounts[c.key].trim() && (!Number.isFinite(Number(amounts[c.key])) || Number(amounts[c.key]) < 0));
    if (bad.length) {
      setErrors(Object.fromEntries(bad.map((c) => [c.key, "Enter an amount, e.g. 25000"])));
      return;
    }
    const hours = halfDayHours.trim() ? Number(halfDayHours) : null;
    if (hours != null && (!Number.isFinite(hours) || hours < 0 || hours > 24)) {
      setErrors({ halfDayHours: "Enter hours from 0 to 24, or leave empty" });
      return;
    }
    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      await api.setSalary(row.member.id, {
        amounts: Object.fromEntries(components.filter((c) => amounts[c.key].trim()).map((c) => [c.key, Number(amounts[c.key])])),
        employeeCode: employeeCode.trim() || null,
        pan: pan.trim().toUpperCase() || null,
        bankName: bankName.trim() || null,
        bankAccount: bankAccount.trim() || null,
        rules: {
          weeklyOff: weeklyOff === ORG ? null : weeklyOff,
          countAbsences: fromToggle(countAbsences),
          halfDayHours: hours,
          sandwichRule: fromToggle(sandwichRule),
        },
      });
      onDone();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k.split(".").pop()!, v])));
      } else setFormError(errorMessage(err));
      setPending(false);
    }
  };

  const group = (type: SalaryComponent["type"], title: string) => (
    <div className="grid gap-2">
      <p className="text-xs font-medium text-ink-muted">{title}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {components
          .filter((c) => c.type === type)
          .map((c) => (
            <FormField key={c.key} id={`amt-${c.key}`} label={c.label} error={errors[c.key]}>
              <Input
                id={`amt-${c.key}`}
                inputMode="decimal"
                placeholder="0"
                value={amounts[c.key]}
                onChange={(e) => setAmounts((a) => ({ ...a, [c.key]: e.target.value.replace(/[^\d.]/g, "") }))}
              />
            </FormField>
          ))}
      </div>
    </div>
  );

  return (
    <form onSubmit={submit} className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Salary · {row.member.name}</DialogTitle>
        <DialogDescription>Monthly amounts in ₹. Leave a component empty if it doesn’t apply.</DialogDescription>
      </DialogHeader>

      {group("earning", "Earnings")}
      {group("deduction", "Deductions")}

      <div className="grid grid-cols-3 gap-2 rounded-xl bg-surface p-3 text-sm">
        <div>
          <p className="text-xs text-ink-muted">Gross</p>
          <p className="tabular-nums">{inr(gross)}</p>
        </div>
        <div>
          <p className="text-xs text-ink-muted">Deductions</p>
          <p className="tabular-nums">{inr(deductions)}</p>
        </div>
        <div>
          <p className="text-xs text-ink-muted">Net (no loss of pay)</p>
          <p className="font-medium tabular-nums">{inr(gross - deductions)}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id="emp-code" label="Employee ID">
          <Input id="emp-code" value={employeeCode} maxLength={40} onChange={(e) => setEmployeeCode(e.target.value)} />
        </FormField>
        <FormField id="emp-pan" label="PAN">
          <Input id="emp-pan" value={pan} maxLength={20} onChange={(e) => setPan(e.target.value)} className="uppercase" />
        </FormField>
        <FormField id="emp-bank" label="Bank name">
          <Input id="emp-bank" value={bankName} maxLength={80} onChange={(e) => setBankName(e.target.value)} />
        </FormField>
        <FormField id="emp-account" label="Bank account" hint="Printed on the slip as you type it (e.g. ••••4521)">
          <Input id="emp-account" value={bankAccount} maxLength={40} onChange={(e) => setBankAccount(e.target.value)} />
        </FormField>
      </div>

      <div className="grid gap-3 rounded-xl border border-border p-3">
        <div>
          <p className="text-sm font-medium text-ink">Payroll rules for {row.member.name.split(" ")[0]}</p>
          <p className="text-xs text-ink-muted">
            Leave on “Organization default” unless this employee works a different week, e.g. comes in on Saturdays
            or has alternate Saturdays off.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="rule-weekly-off" label="Weekly off" hint="Weekly offs are paid and never count as absent.">
            <SelectField
              id="rule-weekly-off"
              value={weeklyOff}
              onChange={setWeeklyOff}
              options={[{ value: ORG, label: `Organization default (${orgWeeklyOff})` }, ...WEEKLY_OFF_OPTIONS]}
            />
          </FormField>
          <FormField id="rule-absences" label="Deduct absences">
            <SelectField
              id="rule-absences"
              value={countAbsences}
              onChange={setCountAbsences}
              options={[
                { value: ORG, label: `Organization default (${settings.countAbsences ? "deduct" : "don’t deduct"})` },
                { value: "on", label: "Deduct days with no check-in" },
                { value: "off", label: "Don’t deduct (e.g. field staff)" },
              ]}
            />
          </FormField>
          <FormField
            id="rule-half-day"
            label="Short day: worked under (hours)"
            hint={`Empty = organization default (${settings.halfDayHours} h)`}
            error={errors.halfDayHours}
          >
            <Input
              id="rule-half-day"
              inputMode="decimal"
              placeholder={String(settings.halfDayHours)}
              value={halfDayHours}
              onChange={(e) => setHalfDayHours(e.target.value.replace(/[^\d.]/g, ""))}
            />
          </FormField>
          <FormField id="rule-sandwich" label="Sandwich rule">
            <SelectField
              id="rule-sandwich"
              value={sandwichRule}
              onChange={setSandwichRule}
              options={[
                { value: ORG, label: `Organization default (${settings.sandwichRule ? "on" : "off"})` },
                { value: "on", label: "On" },
                { value: "off", label: "Off" },
              ]}
            />
          </FormField>
        </div>
      </div>

      {formError && <Banner tone="error">{formError}</Banner>}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Save salary
        </Button>
      </DialogFooter>
    </form>
  );
}
