"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useApiData } from "@/hooks/useApiData";
import { ApiError, api } from "@/lib/api";
import type { InvoiceSettings } from "@/types/invoices";

import { Banner } from "../inventory/shared";
import { errorMessage, stateFromGstin } from "./invoiceOptions";

const load = () => Promise.all([api.invoiceSettings(), api.documentTemplates("invoice").catch(() => [])]);

export function InvoiceSettingsTab({ canManage }: { canManage: boolean }) {
  const { data, error } = useApiData(load);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  return <Form settings={data[0].settings} states={data[0].states} templates={data[1]} canManage={canManage} />;
}

type Key = Exclude<keyof InvoiceSettings, "organization" | "ready" | "nextNumber" | "cnNextNumber" | "financialYear" | "remindersOn" | "reminderDays" | "dueDays">;

function Form({ settings: s, states, templates, canManage }: { settings: InvoiceSettings; states: string[]; templates: { id: string; name: string }[]; canManage: boolean }) {
  const [f, setF] = useState<Record<Key, string>>(() => {
    const keys: Key[] = ["legalName", "gstin", "pan", "state", "address", "email", "phone", "bankName", "accountName", "accountNumber", "ifsc", "branch", "upiId", "prefix", "cnPrefix", "terms", "notes", "templateId", "emailMessage"];
    return Object.fromEntries(keys.map((k) => [k, (s[k] as string | null) ?? ""])) as Record<Key, string>;
  });
  const [saved, setSaved] = useState({ nextNumber: s.nextNumber, cnNextNumber: s.cnNextNumber });
  const [next, setNext] = useState({ nextNumber: String(s.nextNumber), cnNextNumber: String(s.cnNextNumber) });
  const [dueDays, setDueDays] = useState(String(s.dueDays));
  const [remindersOn, setRemindersOn] = useState(s.remindersOn);
  const [reminderDays, setReminderDays] = useState(s.reminderDays.join(", "));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const off = !canManage;
  const on = (k: Key, transform?: (v: string) => string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: transform ? transform(e.target.value) : e.target.value }));
  const field = (k: Key, label: string, opts: { hint?: string; max?: number; upper?: boolean; placeholder?: string; wide?: boolean } = {}) => (
    <FormField id={`ivs-${k}`} label={label} hint={opts.hint} error={errors[k]} className={opts.wide ? "sm:col-span-2" : undefined}>
      <Input id={`ivs-${k}`} value={f[k]} maxLength={opts.max} disabled={off} placeholder={opts.placeholder} onChange={on(k, opts.upper ? (v) => v.toUpperCase() : undefined)} />
    </FormField>
  );

  const example = (prefix: string, n: string) => {
    const number = `${prefix}${s.financialYear}/${(n || "1").padStart(4, "0")}`;
    return `Next: ${number}${number.length > 16 ? ". GST allows at most 16 characters, so shorten the prefix." : ""}`;
  };
  const nextField = (k: "nextNumber" | "cnNextNumber", label: string, prefix: string) => (
    <FormField id={`ivs-${k}`} label={label} hint={example(prefix, next[k])} error={errors[k]}>
      <Input id={`ivs-${k}`} inputMode="numeric" value={next[k]} maxLength={6} disabled={off} onChange={(e) => setNext((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, "") }))} />
    </FormField>
  );

  const save = async () => {
    setPending(true);
    setErrors({});
    setNotice(null);
    const nul = (v: string) => v.trim() || null;
    try {
      // Only sent when changed: invoices issued since this page opened have moved the numbers on.
      const changed = (["nextNumber", "cnNextNumber"] as const).filter((k) => next[k] && Number(next[k]) !== saved[k]);
      const settings = await api.updateInvoiceSettings({
        ...Object.fromEntries(changed.map((k) => [k, Number(next[k])])),
        ...(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, ["prefix", "cnPrefix"].includes(k) ? v.trim() : nul(v)])) as Partial<InvoiceSettings>),
        dueDays: Number(dueDays) || 0,
        remindersOn,
        reminderDays: reminderDays.split(/[\s,]+/).map(Number).filter((n) => n > 0),
      });
      setSaved({ nextNumber: settings.nextNumber, cnNextNumber: settings.cnNextNumber });
      setNext({ nextNumber: String(settings.nextNumber), cnNextNumber: String(settings.cnNextNumber) });
      setNotice({ tone: "success", text: "Invoice settings saved. New invoices use them; issued ones keep what they were issued with." });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setPending(false);
    }
  };

  const gstinState = stateFromGstin(f.gstin);

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <SectionCard title="Your business" description="Printed as the seller on every invoice.">
        <div className="grid gap-4 sm:grid-cols-2">
          {field("legalName", "Legal name", { placeholder: s.organization.name, wide: true })}
          {field("gstin", "GSTIN", { max: 15, upper: true })}
          <FormField id="ivs-state" label="State" error={errors.state} hint={gstinState && gstinState !== f.state ? `Your GSTIN says ${gstinState}` : "Decides CGST + SGST or IGST"}>
            <SelectField id="ivs-state" value={f.state} disabled={off} onChange={(v) => setF((x) => ({ ...x, state: v }))} placeholder="Choose a state" options={states.map((st) => ({ value: st, label: st }))} />
          </FormField>
          {field("pan", "PAN", { max: 10, upper: true })}
          {field("phone", "Phone", { max: 30 })}
          {field("email", "Billing email", { hint: "Shown on invoices" })}
          <FormField id="ivs-address" label="Address" className="sm:col-span-2">
            <Textarea id="ivs-address" rows={2} value={f.address} maxLength={500} disabled={off} onChange={on("address")} placeholder={s.organization.address ?? ""} />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="How clients pay you" description="On every invoice and in the emails.">
        <div className="grid gap-4 sm:grid-cols-2">
          {field("accountName", "Account name")}
          {field("bankName", "Bank")}
          {field("accountNumber", "Account number", { max: 40 })}
          {field("ifsc", "IFSC", { max: 11, upper: true })}
          {field("branch", "Branch")}
          {field("upiId", "UPI ID", { placeholder: "business@bank" })}
        </div>
      </SectionCard>

      <SectionCard title="Numbering & due date" description="Numbers restart at 1 each financial year (April). Moving from other software? Set the next number to carry on from your last invoice.">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          {field("prefix", "Invoice prefix", { max: 10 })}
          {nextField("nextNumber", "Next invoice number", f.prefix)}
          {field("cnPrefix", "Credit note prefix", { max: 10 })}
          {nextField("cnNextNumber", "Next credit note number", f.cnPrefix)}
          <FormField id="ivs-due" label="Due after (days)">
            <Input id="ivs-due" inputMode="numeric" value={dueDays} disabled={off} onChange={(e) => setDueDays(e.target.value.replace(/\D/g, ""))} />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Overdue reminders" description="Emailed to the client with the invoice attached.">
        <div className="grid gap-4">
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={remindersOn} onCheckedChange={setRemindersOn} disabled={off} /> Send reminders automatically
          </label>
          <FormField id="ivs-rem" label="Days after the due date" hint="Comma-separated, e.g. 3, 10, 20 (at most 6)">
            <Input id="ivs-rem" value={reminderDays} disabled={off || !remindersOn} onChange={(e) => setReminderDays(e.target.value)} />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Defaults on new invoices" className="xl:col-span-2">
        <div className="grid gap-4 lg:grid-cols-3">
          <FormField id="ivs-notes" label="Note to the client">
            <Textarea id="ivs-notes" rows={3} value={f.notes} maxLength={2000} disabled={off} onChange={on("notes")} placeholder="Thank you for your business!" />
          </FormField>
          <FormField id="ivs-terms" label="Terms">
            <Textarea id="ivs-terms" rows={3} value={f.terms} maxLength={3000} disabled={off} onChange={on("terms")} placeholder={"1. Payment due within 15 days.\n2. Interest at 18% p.a. on late payments."} />
          </FormField>
          <FormField id="ivs-tpl" label="Design" hint="Built-in GST layout, or your own template from Documents (type Invoice)">
            <SelectField id="ivs-tpl" value={f.templateId} disabled={off} onChange={(v) => setF((x) => ({ ...x, templateId: v }))} options={[{ value: "", label: "Built-in tax invoice" }, ...templates.map((t) => ({ value: t.id, label: t.name }))]} />
          </FormField>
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
