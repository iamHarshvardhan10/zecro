"use client";

import { ExternalLink, Loader2, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import type { LeaveType } from "@/types/leaves";
import type { PayrollSettings, SalaryComponent, WeeklyOff } from "@/types/payroll";

import { keyFromLabel } from "../documents/editor/fields";
import { STARTER_TEMPLATES } from "../documents/starterTemplates";
import { Banner } from "./PayrollRunView";
import { LEAVE_TYPE_LABELS, WEEKLY_OFF_OPTIONS, errorMessage } from "./payrollOptions";

const load = () => Promise.all([api.payrollSettings(), api.documentTemplates()]);
const NO_TEMPLATE = "none";

export function PayrollSettingsView({ canManage }: { canManage: boolean }) {
  const { data, error } = useApiData(load);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  return <SettingsForm settings={data[0]} templates={data[1]} canManage={canManage} />;
}

function SettingsForm({
  settings,
  templates,
  canManage,
}: {
  settings: PayrollSettings;
  templates: { id: string; name: string; category: string }[];
  canManage: boolean;
}) {
  const [templateId, setTemplateId] = useState(settings.templateId ?? settings.suggestedTemplate?.id ?? NO_TEMPLATE);
  const [components, setComponents] = useState<SalaryComponent[]>(settings.components);
  const [paidLeaveTypes, setPaidLeaveTypes] = useState<LeaveType[]>(settings.paidLeaveTypes);
  const [weeklyOff, setWeeklyOff] = useState<WeeklyOff>(settings.weeklyOff);
  const [sandwichRule, setSandwichRule] = useState(settings.sandwichRule);
  const [countAbsences, setCountAbsences] = useState(settings.countAbsences);
  const [halfDayHours, setHalfDayHours] = useState(String(settings.halfDayHours));
  const [templateList, setTemplateList] = useState(templates);
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const reserved = new Set(settings.fields.map((f) => f.key));
  const templateOptions = [
    { value: NO_TEMPLATE, label: "Not chosen" },
    ...[...templateList]
      .sort((a, b) => Number(b.category === "salary_slip") - Number(a.category === "salary_slip"))
      .map((t) => ({ value: t.id, label: t.category === "salary_slip" ? t.name : `${t.name} (other type)` })),
  ];

  const createFromStarter = async () => {
    const starter = STARTER_TEMPLATES.find((s) => s.id === "salary_slip")!;
    setCreating(true);
    setNotice(null);
    try {
      const t = await api.createDocumentTemplate({
        name: "Salary slip",
        category: "salary_slip",
        description: starter.description,
        content: starter.content,
        header: starter.header,
        footer: starter.footer,
        page: starter.page,
        fields: starter.fields,
      });
      setTemplateList((list) => [{ id: t.id, name: t.name, category: t.category }, ...list]);
      setTemplateId(t.id);
      await api.updatePayrollSettings({ templateId: t.id });
      setNotice({ tone: "success", text: "Salary slip template created. Open it to add your logo, colours and layout." });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setCreating(false);
    }
  };

  const save = async () => {
    const hours = Number(halfDayHours);
    if (!Number.isFinite(hours) || hours < 0 || hours > 24) {
      setNotice({ tone: "error", text: "Short-day hours must be a number from 0 to 24." });
      return;
    }
    const clean = components.map((c) => ({ ...c, label: c.label.trim() }));
    if (clean.some((c) => !c.label)) {
      setNotice({ tone: "error", text: "Every salary component needs a name." });
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      await api.updatePayrollSettings({
        templateId: templateId === NO_TEMPLATE ? null : templateId,
        components: clean,
        paidLeaveTypes,
        weeklyOff,
        sandwichRule,
        countAbsences,
        halfDayHours: hours,
      });
      setNotice({ tone: "success", text: "Payroll settings saved. This month’s figures now use them." });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setPending(false);
    }
  };

  const addComponent = (type: SalaryComponent["type"]) => {
    const label = type === "earning" ? "New allowance" : "New deduction";
    let key = keyFromLabel(label);
    for (let n = 2; components.some((c) => c.key === key) || reserved.has(key); n++) key = `${keyFromLabel(label)}_${n}`;
    setComponents((list) => [...list, { key, label, type }]);
  };

  const componentRows = (type: SalaryComponent["type"]) =>
    components
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => c.type === type)
      .map(({ c, i }) => (
        <li key={c.key} className="flex items-center gap-2">
          <Input
            value={c.label}
            disabled={!canManage}
            maxLength={60}
            aria-label="Component name"
            onChange={(e) => setComponents((list) => list.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
            className="h-8"
          />
          <code className="hidden shrink-0 text-[11px] text-ink-subtle sm:block">{c.key}</code>
          {canManage && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${c.label}`}
              onClick={() => setComponents((list) => list.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          )}
        </li>
      ));

  const chosen = templateList.find((t) => t.id === templateId);

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <SectionCard title="Salary slip design" description="Your organization’s own template, filled in for each employee.">
        <div className="grid gap-3">
          <SelectField
            value={templateId}
            onChange={setTemplateId}
            options={templateOptions}
            disabled={!canManage}
            aria-label="Salary slip template"
          />
          {templateId === NO_TEMPLATE && settings.suggestedTemplate === null && (
            <p className="text-xs text-ink-muted">You don’t have a salary slip template yet.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {chosen && (
              <Button variant="outline" size="sm" render={<Link href={`/dashboard/documents/templates/${chosen.id}`} />}>
                <ExternalLink /> Open in designer
              </Button>
            )}
            {canManage && (
              <Button variant="outline" size="sm" onClick={() => void createFromStarter()} disabled={creating}>
                {creating ? <Loader2 className="animate-spin" /> : <Plus />} New from the ready-made design
              </Button>
            )}
          </div>
          <p className="text-xs text-ink-subtle">
            In the designer, a salary slip template has a “Payroll fields” list: employee details, each component below,
            loss of pay, net pay in words, and a ready “Salary table” you can drop in. You can also import your current
            Word salary slip as a template and add the fields to it.
          </p>
        </div>
      </SectionCard>

      <SectionCard title="Salary components" description="What you pay and deduct each month. HR enters the amounts per employee.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-2">
            <p className="text-xs font-medium text-ink-muted">Earnings</p>
            <ul className="grid gap-1.5">{componentRows("earning")}</ul>
            {canManage && (
              <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => addComponent("earning")}>
                <Plus /> Add earning
              </Button>
            )}
          </div>
          <div className="grid content-start gap-2">
            <p className="text-xs font-medium text-ink-muted">Deductions</p>
            <ul className="grid gap-1.5">{componentRows("deduction")}</ul>
            {canManage && (
              <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => addComponent("deduction")}>
                <Plus /> Add deduction
              </Button>
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Loss of pay"
        description="Deducted at monthly gross ÷ 30 per day, on top of the components."
        className="xl:col-span-2"
      >
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="grid content-start gap-2">
            <p className="text-sm text-ink">Paid leave</p>
            <p className="text-xs text-ink-muted">Approved leave of an unticked type is deducted (a half day counts 0.5).</p>
            {(Object.keys(LEAVE_TYPE_LABELS) as LeaveType[]).map((type) => (
              <label key={type} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={paidLeaveTypes.includes(type)}
                  disabled={!canManage}
                  onCheckedChange={(on) =>
                    setPaidLeaveTypes((list) => (on ? [...list, type] : list.filter((t) => t !== type)))
                  }
                />
                {LEAVE_TYPE_LABELS[type]}
              </label>
            ))}
          </div>

          <div className="grid content-start gap-3">
            <FormField id="weekly-off" label="Weekly off" hint="Weekly offs, and the holidays listed under Leaves → Holidays, are paid and never count as absent. Employees with a different week can have their own under Salaries → Edit.">
              <SelectField id="weekly-off" value={weeklyOff} onChange={setWeeklyOff} options={WEEKLY_OFF_OPTIONS} disabled={!canManage} />
            </FormField>
            <label className="flex items-start gap-3">
              <Switch checked={sandwichRule} onCheckedChange={setSandwichRule} disabled={!canManage} />
              <span>
                <span className="block text-sm text-ink">Sandwich rule</span>
                <span className="block text-xs text-ink-muted">
                  Weekly offs and holidays between two full days of loss of pay are deducted too (absent Friday and Monday → the
                  weekend is deducted).
                </span>
              </span>
            </label>
          </div>

          <div className="grid content-start gap-3">
            <label className="flex items-start gap-3">
              <Switch checked={countAbsences} onCheckedChange={setCountAbsences} disabled={!canManage} />
              <span>
                <span className="block text-sm text-ink">Deduct absences</span>
                <span className="block text-xs text-ink-muted">
                  A working day with no check-in and no approved leave is a day of loss of pay. Counted from your first
                  attendance check-in on, so it never applies before you started using Attendance.
                </span>
              </span>
            </label>
            <FormField id="half-day-hours" label="Short day: worked under (hours)" hint="Checked in and out but worked less: half a day is deducted.">
              <Input
                id="half-day-hours"
                inputMode="decimal"
                value={halfDayHours}
                disabled={!canManage || !countAbsences}
                onChange={(e) => setHalfDayHours(e.target.value)}
                className="w-28"
              />
            </FormField>
          </div>
        </div>
      </SectionCard>

      {notice && (
        <div className="xl:col-span-2">
          <Banner tone={notice.tone}>{notice.text}</Banner>
        </div>
      )}
      {canManage && (
        <div className="flex justify-end xl:col-span-2">
          <Button className="rounded-full" onClick={() => void save()} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Save settings
          </Button>
        </div>
      )}
    </div>
  );
}
