"use client";

import { CheckCircle2, CircleAlert, Mail } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatTimestamp } from "@/lib/format";
import type { DocumentEmailRecord, TemplateField } from "@/types/documents";

import { formatFieldValue, type FieldRef } from "./fields";

type Props = {
  /** Fields still in the document. */
  remaining: FieldRef[];
  /** The fields the document's template declared (for their type and default). */
  fieldDefs: TemplateField[];
  onFill: (values: Record<string, string>) => void;
  emails: DocumentEmailRecord[];
  editable: boolean;
};

export function DocumentSidePanel({ remaining, fieldDefs, onFill, emails, editable }: Props) {
  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <div>
          <h3 className="text-sm font-medium text-ink">Fill in</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            {remaining.length
              ? "These fields are still blank in the document. Fill them here, or click a field in the page and type over it."
              : "Every field is filled in."}
          </p>
        </div>
        {remaining.length > 0 ? (
          <FillForm key={remaining.map((r) => r.key).join()} remaining={remaining} fieldDefs={fieldDefs} onFill={onFill} editable={editable} />
        ) : (
          <p className="flex items-center gap-2 rounded-lg bg-brand-lime-soft px-3 py-2 text-xs text-[#55700a]">
            <CheckCircle2 className="size-4" /> Ready to send
          </p>
        )}
      </section>

      <section className="grid gap-2">
        <h3 className="text-sm font-medium text-ink">Sent</h3>
        {emails.length === 0 ? (
          <p className="text-xs text-ink-muted">Not emailed yet.</p>
        ) : (
          <ul className="grid gap-2">
            {emails.map((e) => (
              <li key={e.id} className="rounded-lg bg-surface px-3 py-2 text-xs">
                <p className="flex items-center gap-1.5 font-medium text-ink">
                  {e.delivered ? <Mail className="size-3.5" /> : <CircleAlert className="size-3.5 text-amber-600" />}
                  <span className="truncate">{e.to.join(", ")}</span>
                </p>
                <p className="mt-0.5 text-ink-muted">
                  {formatTimestamp(e.createdAt)} · {e.formats.map((f) => f.toUpperCase()).join(" + ")}
                  {e.sentBy ? ` · by ${e.sentBy.name}` : ""}
                  {!e.delivered && " · not delivered"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function FillForm({
  remaining,
  fieldDefs,
  onFill,
  editable,
}: Omit<Props, "emails">) {
  const defs = new Map(fieldDefs.map((f) => [f.key, f]));
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(remaining.map((r) => [r.key, defs.get(r.key)?.defaultValue ?? ""])),
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const filled = Object.fromEntries(
      remaining
        .map((r) => [r.key, formatFieldValue(defs.get(r.key)?.type ?? "text", (values[r.key] ?? "").trim())] as const)
        .filter(([, v]) => v),
    );
    if (Object.keys(filled).length) onFill(filled);
  };

  const anyValue = Object.values(values).some((v) => v.trim());

  return (
    <form onSubmit={submit} className="grid gap-2.5">
      {remaining.map((r) => {
        const type = defs.get(r.key)?.type ?? "text";
        const id = `fill-${r.key}`;
        return (
          <label key={r.key} htmlFor={id} className="grid gap-1">
            <span className="text-xs text-ink-muted">{r.label}</span>
            {type === "multiline" ? (
              <Textarea
                id={id}
                rows={3}
                disabled={!editable}
                value={values[r.key] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [r.key]: e.target.value }))}
              />
            ) : (
              <Input
                id={id}
                type={type === "date" ? "date" : "text"}
                inputMode={type === "number" ? "decimal" : undefined}
                disabled={!editable}
                value={values[r.key] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [r.key]: e.target.value }))}
                className="h-8"
              />
            )}
          </label>
        );
      })}
      {editable && (
        <Button type="submit" size="sm" disabled={!anyValue}>
          Fill into document
        </Button>
      )}
    </form>
  );
}
