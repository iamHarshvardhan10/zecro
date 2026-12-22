"use client";

import type { Editor } from "@tiptap/react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { DocumentCategory, FieldType, TemplateField } from "@/types/documents";

import type { Band } from "./DocumentCanvas";
import { BUILT_IN_FIELDS, FIELD_TYPES, PAGE_FIELDS, keyFromLabel, type FieldRef } from "./fields";

type FieldsPanelProps = {
  fields: TemplateField[];
  onChange: (fields: TemplateField[]) => void;
  editors: Record<Band, Editor | null>;
  activeEditor: Editor | null;
  activeBand: Band;
  editable: boolean;
  category: DocumentCategory;
};

// Filled in by Payroll when it makes a salary slip from this template (backend payroll.service.js).
const PAYROLL_FIELDS: FieldRef[] = [
  { key: "month", label: "Pay period" },
  { key: "employee_name", label: "Employee name" },
  { key: "employee_id", label: "Employee ID" },
  { key: "designation", label: "Designation" },
  { key: "department", label: "Department" },
  { key: "date_of_joining", label: "Date of joining" },
  { key: "pan", label: "PAN" },
  { key: "bank_name", label: "Bank name" },
  { key: "bank_account", label: "Bank account" },
  { key: "working_days", label: "Working days" },
  { key: "paid_days", label: "Paid days" },
  { key: "lop_days", label: "Loss of pay days" },
  { key: "lop_amount", label: "Loss of pay amount" },
  { key: "gross_earnings", label: "Gross earnings" },
  { key: "total_deductions", label: "Total deductions" },
  { key: "net_pay", label: "Net pay" },
  { key: "net_pay_words", label: "Net pay in words" },
];
const SALARY_TABLE: FieldRef = { key: "salary_table", label: "Salary table" };

// Filled in from the employee's record when People makes an HR letter from this template
// (backend hrRecords.service.js LETTER_FIELDS).
const HR_LETTER_FIELDS: FieldRef[] = [
  { key: "employee_name", label: "Employee name" },
  { key: "employee_first_name", label: "Employee first name" },
  { key: "employee_id", label: "Employee ID" },
  { key: "employee_email", label: "Employee email" },
  { key: "designation", label: "Designation" },
  { key: "department", label: "Department" },
  { key: "employment_type", label: "Employment type" },
  { key: "date_of_joining", label: "Date of joining" },
  { key: "reporting_manager", label: "Reporting manager" },
  { key: "work_location", label: "Work location" },
  { key: "employee_address", label: "Employee address" },
  { key: "probation_months", label: "Probation (months)" },
  { key: "probation_end_date", label: "Probation end date" },
  { key: "confirmation_date", label: "Confirmation date" },
  { key: "notice_period_days", label: "Notice period (days)" },
  { key: "resignation_date", label: "Resignation date" },
  { key: "last_working_day", label: "Last working day" },
  { key: "annual_ctc", label: "Annual CTC" },
  { key: "annual_ctc_words", label: "Annual CTC in words" },
  { key: "monthly_gross", label: "Monthly gross salary" },
];
const HR_CATEGORIES: DocumentCategory[] = ["offer_letter", "letter", "contract"];

// Filled in by Proposals when it makes a proposal from this template (backend proposal.service.js).
const PROPOSAL_FIELDS: FieldRef[] = [
  { key: "proposal_number", label: "Proposal number" },
  { key: "proposal_title", label: "Proposal title" },
  { key: "proposal_date", label: "Proposal date" },
  { key: "valid_until", label: "Valid until" },
  { key: "client_company", label: "Client company" },
  { key: "client_name", label: "Client contact" },
  { key: "client_address", label: "Client address" },
  { key: "client_gstin", label: "Client GSTIN" },
  { key: "subtotal", label: "Subtotal" },
  { key: "discount_total", label: "Discount" },
  { key: "tax_total", label: "GST total" },
  { key: "total_amount", label: "Total amount" },
  { key: "total_words", label: "Total in words" },
];
const PRICING_TABLE: FieldRef = { key: "pricing_table", label: "Pricing table" };
const PROPOSAL_CATEGORIES: DocumentCategory[] = ["proposal", "quotation"];

const TYPE_LABEL = Object.fromEntries(FIELD_TYPES.map((t) => [t.value, t.label])) as Record<FieldType, string>;

/** Side panel of the template designer: the template's fill-in fields, plus built-in ones to insert. */
export function FieldsPanel({ fields, onChange, editors, activeEditor, activeBand, editable, category }: FieldsPanelProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const canSeePayroll = usePermission("payroll.view");
  const [components, setComponents] = useState<FieldRef[]>([]);

  // Salary components (Basic, HRA…) are fields too; their list lives in the payroll settings.
  useEffect(() => {
    if (category !== "salary_slip" || !canSeePayroll) return;
    let cancelled = false;
    api.payrollSettings().then(
      (s) => !cancelled && setComponents(s.components.map((c) => ({ key: c.key, label: c.label }))),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [category, canSeePayroll]);

  const insert = (ref: FieldRef) => activeEditor?.chain().focus().insertField(ref).run();
  const everyEditor = (fn: (e: Editor) => void) => Object.values(editors).forEach((e) => e && fn(e));

  const add = (field: TemplateField) => {
    onChange([...fields, field]);
    insert(field);
  };

  const update = (key: string, next: TemplateField) => {
    onChange(fields.map((f) => (f.key === key ? next : f)));
    everyEditor((e) => e.commands.relabelField(key, next.label));
    setEditing(null);
  };

  const remove = (key: string) => {
    onChange(fields.filter((f) => f.key !== key));
    everyEditor((e) => e.commands.removeField(key));
  };

  const inBand = activeBand !== "content";

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <div>
          <h3 className="text-sm font-medium text-ink">Fill-in fields</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            Put a field wherever a value changes from one document to the next (client name, salary…). It is asked for
            when someone creates a document from this template.
          </p>
        </div>

        {fields.length > 0 && (
          <ul className="grid gap-1.5">
            {fields.map((field) =>
              editing === field.key ? (
                <li key={field.key}>
                  <FieldForm
                    initial={field}
                    existingKeys={fields.map((f) => f.key)}
                    onCancel={() => setEditing(null)}
                    onSave={(next) => update(field.key, next)}
                  />
                </li>
              ) : (
                <li key={field.key} className="group flex items-center gap-2 rounded-lg bg-surface px-2.5 py-1.5">
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => insert(field)}
                    className="min-w-0 flex-1 text-left disabled:cursor-default"
                    title={editable ? "Insert at the cursor" : undefined}
                  >
                    <span className="block truncate text-sm text-ink">{field.label}</span>
                    <span className="block truncate font-mono text-[11px] text-ink-subtle">
                      {field.key} · {TYPE_LABEL[field.type]}
                      {field.defaultValue ? ` · default “${field.defaultValue}”` : ""}
                    </span>
                  </button>
                  {editable && (
                    <span className="flex shrink-0 gap-0.5 opacity-60 group-hover:opacity-100">
                      <Button variant="ghost" size="icon-xs" aria-label={`Insert ${field.label}`} onClick={() => insert(field)}>
                        <Plus />
                      </Button>
                      <Button variant="ghost" size="icon-xs" aria-label={`Edit ${field.label}`} onClick={() => setEditing(field.key)}>
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Delete ${field.label}`}
                        onClick={() => remove(field.key)}
                        className="hover:text-red-600"
                      >
                        <Trash2 />
                      </Button>
                    </span>
                  )}
                </li>
              ),
            )}
          </ul>
        )}

        {editable && <FieldForm key={fields.length} existingKeys={fields.map((f) => f.key)} onSave={add} />}
      </section>

      {category === "salary_slip" && (
        <section className="grid gap-2">
          <div>
            <h3 className="text-sm font-medium text-ink">Payroll fields</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Filled in for each employee when Payroll makes their slip. Put the salary table on a line of its own: it
              becomes the full earnings and deductions table, loss of pay included.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[SALARY_TABLE, ...PAYROLL_FIELDS, ...components].map((ref) => (
              <FieldChip key={ref.key} field={ref} disabled={!editable} onClick={() => insert(ref)} tone="lime" />
            ))}
          </div>
        </section>
      )}

      {PROPOSAL_CATEGORIES.includes(category) && (
        <section className="grid gap-2">
          <div>
            <h3 className="text-sm font-medium text-ink">Proposal fields</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Filled in when a proposal is made on the Proposals page. Put the pricing table on a line of its own: it becomes the itemised table with
              discount, GST by rate and the total.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[PRICING_TABLE, ...PROPOSAL_FIELDS].map((ref) => (
              <FieldChip key={ref.key} field={ref} disabled={!editable} onClick={() => insert(ref)} tone="lime" />
            ))}
          </div>
        </section>
      )}

      {HR_CATEGORIES.includes(category) && (
        <section className="grid gap-2">
          <div>
            <h3 className="text-sm font-medium text-ink">Employee fields</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Filled in from the employee’s record when you make a letter from People. Anything they don’t have yet is left to fill in.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HR_LETTER_FIELDS.map((ref) => (
              <FieldChip key={ref.key} field={ref} disabled={!editable} onClick={() => insert(ref)} tone="lime" />
            ))}
          </div>
        </section>
      )}

      <section className="grid gap-2">
        <div>
          <h3 className="text-sm font-medium text-ink">Filled in automatically</h3>
          <p className="mt-0.5 text-xs text-ink-muted">From your organization details and whoever creates the document.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {BUILT_IN_FIELDS.map((ref) => (
            <FieldChip key={ref.key} field={ref} disabled={!editable} onClick={() => insert(ref)} />
          ))}
        </div>
      </section>

      <section className="grid gap-2">
        <div>
          <h3 className="text-sm font-medium text-ink">Page numbers</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            {inBand ? "Insert into the header or footer." : "Click in the header or footer first, then insert."}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PAGE_FIELDS.map((ref) => (
            <FieldChip key={ref.key} field={ref} disabled={!editable || !inBand} onClick={() => insert(ref)} tone="blue" />
          ))}
        </div>
      </section>
    </div>
  );
}

function FieldChip({
  field,
  disabled,
  onClick,
  tone = "purple",
}: {
  field: FieldRef;
  disabled: boolean;
  onClick: () => void;
  tone?: "purple" | "blue" | "lime";
}) {
  const tones = {
    purple: "bg-brand-purple-soft text-[#6b3fa0]",
    blue: "bg-brand-blue-soft text-[#2f5f9e]",
    lime: "bg-brand-lime-soft text-[#55700a]",
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`rounded-md px-2 py-1 text-xs transition hover:brightness-95 disabled:opacity-50 ${tones[tone]}`}
    >
      + {field.label}
    </button>
  );
}

function FieldForm({
  initial,
  existingKeys,
  onSave,
  onCancel,
}: {
  initial?: TemplateField;
  existingKeys: string[];
  onSave: (field: TemplateField) => void;
  onCancel?: () => void;
}) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [type, setType] = useState<FieldType>(initial?.type ?? "text");
  const [defaultValue, setDefaultValue] = useState(initial?.defaultValue ?? "");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) {
      setError("Give the field a name");
      return;
    }
    let key = initial?.key;
    if (!key) {
      // A unique key from the label: client_name, client_name_2…
      const base = keyFromLabel(trimmed);
      key = base;
      for (let n = 2; existingKeys.includes(key) || key === "page" || key === "numpages"; n++) key = `${base}_${n}`;
    }
    onSave({ key, label: trimmed.slice(0, 60), type, defaultValue: defaultValue.slice(0, 2000) });
    if (!initial) {
      setLabel("");
      setDefaultValue("");
    }
    setError(null);
  };

  return (
    <form onSubmit={submit} className="grid gap-2 rounded-lg border border-dashed border-border p-2.5">
      <Input
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder={initial ? "Field name" : "New field, e.g. Client name"}
        aria-label="Field name"
        className="h-8"
        maxLength={60}
      />
      <div className="grid grid-cols-2 gap-2">
        <SelectField value={type} onChange={setType} options={FIELD_TYPES} aria-label="Field type" className="h-8" />
        <Input
          value={defaultValue}
          onChange={(e) => setDefaultValue(e.target.value)}
          placeholder="Default (optional)"
          aria-label="Default value"
          className="h-8"
        />
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex justify-end gap-1.5">
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            <X /> Cancel
          </Button>
        )}
        <Button type="submit" size="sm" variant={initial ? "default" : "outline"}>
          {initial ? <Check /> : <Plus />}
          {initial ? "Save" : "Add & insert"}
        </Button>
      </div>
    </form>
  );
}
