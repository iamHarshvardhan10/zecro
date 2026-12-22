"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api";
import type { InvoiceDetail, InvoiceOptions } from "@/types/invoices";

import { Banner } from "../inventory/shared";
import { ItemsEditor, itemRow, rowsToItems, type ItemRow } from "./ItemsEditor";
import { addDays, errorMessage, isIntra, todayIso } from "./invoiceOptions";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  invoice: InvoiceDetail | null;
  presetClientId?: string | null;
  states: string[];
  onSaved: (i: InvoiceDetail, created: boolean) => void;
};

export function InvoiceEditor(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-5xl">{props.open && <Loader {...props} />}</DialogContent>
    </Dialog>
  );
}

function Loader(props: Props) {
  const [options, setOptions] = useState<InvoiceOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    api.invoiceOptions().then(
      (o) => !cancelled && setOptions(o),
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, []);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!options) return <Skeleton className="h-96" />;
  return <Form {...props} options={options} />;
}

const NONE = "";

function Form({ invoice: inv, presetClientId, options, states, onOpenChange, onSaved }: Props & { options: InvoiceOptions }) {
  const firstClient = options.clients.find((c) => c.id === (inv?.client?.id ?? presetClientId));
  const [clientId, setClientId] = useState(firstClient?.id ?? NONE);
  const [placeOfSupply, setPlaceOfSupply] = useState(inv?.placeOfSupply ?? firstClient?.state ?? options.seller.state ?? "");
  const [projectId, setProjectId] = useState(inv?.project?.id ?? NONE);
  const [title, setTitle] = useState(inv?.title ?? "");
  const [issueDate, setIssueDate] = useState(inv?.issueDate ?? todayIso());
  const [dueDate, setDueDate] = useState(inv?.dueDate ?? addDays(todayIso(), options.seller.dueDays));
  const [rows, setRows] = useState<ItemRow[]>(() => (inv?.items.length ? inv.items.map(itemRow) : [itemRow()]));
  const [notes, setNotes] = useState(inv ? (inv.notes ?? "") : (options.seller.notes ?? ""));
  const [terms, setTerms] = useState(inv ? (inv.terms ?? "") : (options.seller.terms ?? ""));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const intra = isIntra(options.seller.state, placeOfSupply);
  const client = options.clients.find((c) => c.id === clientId);

  const pickClient = (id: string) => {
    setClientId(id);
    const c = options.clients.find((x) => x.id === id);
    if (c?.state) setPlaceOfSupply(c.state);
    setProjectId(NONE);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = rowsToItems(rows);
    const errs: Record<string, string> = {};
    if (!clientId) errs.clientId = "Choose a client";
    if (!placeOfSupply) errs.placeOfSupply = "Choose the place of supply";
    if (!items.length) errs.items = "Add at least one item";
    if (dueDate < issueDate) errs.dueDate = "Can’t be before the invoice date";
    if (Object.keys(errs).length) return setErrors(errs);
    setPending(true);
    setErrors({});
    setFormError(null);
    const data = {
      clientId,
      placeOfSupply,
      projectId: projectId || null,
      title: title.trim() || null,
      issueDate,
      dueDate,
      items,
      notes: notes.trim() || null,
      terms: terms.trim() || null,
    };
    try {
      onSaved(inv ? await api.updateInvoice(inv.id, data) : await api.createInvoice(data), !inv);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <DialogHeader>
        <DialogTitle>{inv ? "Edit draft invoice" : "New invoice"}</DialogTitle>
        <DialogDescription>Saved as a draft. It gets its number when you send it (or mark it sent); after that it can only be corrected with a credit note.</DialogDescription>
      </DialogHeader>
      {!options.seller.state && <Banner tone="warning">Set your state and GSTIN in Invoices → Settings first; it decides CGST + SGST or IGST.</Banner>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FormField id="iv-client" label="Client" error={errors.clientId} className="lg:col-span-2">
          <SelectField id="iv-client" value={clientId} onChange={pickClient} placeholder="Choose a client" options={options.clients.map((c) => ({ value: c.id, label: c.name }))} />
        </FormField>
        <FormField
          id="iv-pos"
          label="Place of supply"
          error={errors.placeOfSupply}
          hint={placeOfSupply ? (intra ? "Same state as you: CGST + SGST" : "Another state: IGST") : undefined}
        >
          <SelectField id="iv-pos" value={placeOfSupply} onChange={setPlaceOfSupply} placeholder="State" options={states.map((s) => ({ value: s, label: s }))} />
        </FormField>
        <FormField id="iv-project" label="Project (optional)">
          <SelectField
            id="iv-project"
            value={projectId}
            onChange={setProjectId}
            options={[{ value: NONE, label: "None" }, ...options.projects.filter((p) => p.clientId === clientId).map((p) => ({ value: p.id, label: p.name }))]}
          />
        </FormField>
        <FormField id="iv-title" label="What it’s for" hint="Shown in lists and the email" className="lg:col-span-2">
          <Input id="iv-title" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Website – January retainer" />
        </FormField>
        <FormField id="iv-date" label="Invoice date">
          <Input id="iv-date" type="date" value={issueDate} onChange={(e) => e.target.value && setIssueDate(e.target.value)} />
        </FormField>
        <FormField id="iv-due" label="Due date" error={errors.dueDate}>
          <Input id="iv-due" type="date" min={issueDate} value={dueDate} onChange={(e) => e.target.value && setDueDate(e.target.value)} />
        </FormField>
      </div>
      {client && !client.gstin && <p className="-mt-3 text-xs text-ink-muted">{client.name} has no GSTIN: the invoice shows them as unregistered (B2C).</p>}

      <section className="grid gap-2">
        <h3 className="text-sm font-medium">Items</h3>
        <ItemsEditor rows={rows} onChange={setRows} intra={intra} error={errors.items} />
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="iv-notes" label="Note to the client">
          <Textarea id="iv-notes" rows={2} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
        </FormField>
        <FormField id="iv-terms" label="Terms">
          <Textarea id="iv-terms" rows={2} value={terms} maxLength={3000} onChange={(e) => setTerms(e.target.value)} />
        </FormField>
      </div>

      {formError && <Banner tone="error">{formError}</Banner>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {inv ? "Save draft" : "Save as draft"}
        </Button>
      </DialogFooter>
    </form>
  );
}
