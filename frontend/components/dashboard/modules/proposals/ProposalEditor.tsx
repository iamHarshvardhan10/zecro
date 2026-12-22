"use client";

import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api";
import type { ProposalDetail, ProposalItem, ProposalOptions } from "@/types/proposals";

import { Banner } from "../inventory/shared";
import { GST_RATES, errorMessage, inr, priceItems } from "./proposalOptions";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  proposal: ProposalDetail | null; // null = new
  /** Start a new proposal for this deal / client (from the CRM). */
  preset?: { dealId?: string | null; clientId?: string | null } | null;
  onSaved: (p: ProposalDetail, created: boolean) => void;
};

export function ProposalEditor(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-5xl">{props.open && <Loader {...props} />}</DialogContent>
    </Dialog>
  );
}

function Loader(props: Props) {
  const [options, setOptions] = useState<ProposalOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    api.proposalOptions().then(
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

type Row = { key: number; description: string; details: string; quantity: string; unit: string; rate: string; gstRate: string; discountPct: string };
let nextKey = 0;
const row = (i?: Partial<ProposalItem>): Row => ({
  key: ++nextKey,
  description: i?.description ?? "",
  details: i?.details ?? "",
  quantity: String(i?.quantity ?? 1),
  unit: i?.unit ?? "",
  rate: i?.rate != null ? String(i.rate) : "",
  gstRate: String(i?.gstRate ?? 18),
  discountPct: i?.discountPct ? String(i.discountPct) : "",
});
const NONE = "";

function Form({ proposal: p, preset, options, onOpenChange, onSaved }: Props & { options: ProposalOptions }) {
  const presetDeal = options.deals.find((d) => d.id === (p?.deal?.id ?? preset?.dealId));
  const [title, setTitle] = useState(p?.title ?? presetDeal?.title ?? "");
  const [dealId, setDealId] = useState(p?.deal?.id ?? preset?.dealId ?? NONE);
  const [clientId, setClientId] = useState(p?.client?.id ?? preset?.clientId ?? presetDeal?.clientId ?? NONE);
  const [recipientName, setRecipientName] = useState(p?.recipientName ?? presetDeal?.contact ?? "");
  const [recipientEmail, setRecipientEmail] = useState(p?.recipientEmail ?? presetDeal?.contactEmail ?? "");
  const [templateId, setTemplateId] = useState(p?.template?.id ?? options.settings.templateId ?? options.templates[0]?.id ?? NONE);
  const [validUntil, setValidUntil] = useState(p?.validUntil ?? "");
  const [rows, setRows] = useState<Row[]>(() => (p?.latest?.items.length ? p.latest.items.map(row) : [row(presetDeal?.value ? { description: presetDeal.title, rate: presetDeal.value } : undefined)]));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmRebuild, setConfirmRebuild] = useState(false);

  const toItem = (r: Row): ProposalItem => ({
    description: r.description.trim(),
    details: r.details.trim() || null,
    quantity: Number(r.quantity) || 0,
    unit: r.unit.trim() || null,
    rate: Number(r.rate) || 0,
    gstRate: Number(r.gstRate) || 0,
    discountPct: Number(r.discountPct) || 0,
  });
  const items: ProposalItem[] = rows.filter((r) => r.description.trim()).map(toItem);
  const priced = priceItems(items);
  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, by: number) =>
    setRows((rs) => {
      const next = [...rs];
      const [r] = next.splice(i, 1);
      next.splice(i + by, 0, r);
      return next;
    });

  // Picking a deal brings its client and contact.
  const pickDeal = (id: string) => {
    setDealId(id);
    const d = options.deals.find((x) => x.id === id);
    if (!d) return;
    if (d.clientId) setClientId(d.clientId);
    if (!title.trim()) setTitle(d.title);
    if (!recipientName.trim() && d.contact) setRecipientName(d.contact);
    if (!recipientEmail.trim() && d.contactEmail) setRecipientEmail(d.contactEmail);
  };
  const pickClient = (id: string) => {
    setClientId(id);
    const c = options.clients.find((x) => x.id === id);
    const main = c?.contacts.find((k) => k.isPrimary) ?? c?.contacts[0];
    if (main && !recipientName.trim()) setRecipientName(main.name);
    if (main?.email && !recipientEmail.trim()) setRecipientEmail(main.email);
    if (dealId && options.deals.find((d) => d.id === dealId)?.clientId !== id) setDealId(NONE);
  };
  const dealsShown = options.deals.filter((d) => !clientId || !d.clientId || d.clientId === clientId);

  const submit = async (force = false) => {
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = "Give the proposal a title";
    if (!clientId && !dealId) errs.clientId = "Choose a client or a deal";
    if (!templateId) errs.templateId = "Choose a template";
    if (!items.length) errs.items = "Add at least one item";
    rows.forEach((r) => {
      if (r.description.trim() && !(Number(r.quantity) > 0)) errs[`q${r.key}`] = "> 0";
    });
    if (Object.keys(errs).length) return setErrors(errs);
    if (p?.latest?.editedSinceBuild && !force) return setConfirmRebuild(true);
    setPending(true);
    setErrors({});
    setFormError(null);
    const data = {
      title: title.trim(),
      clientId: clientId || null,
      dealId: dealId || null,
      recipientName: recipientName.trim() || null,
      recipientEmail: recipientEmail.trim() || null,
      templateId: templateId || null,
      validUntil: validUntil || null,
      items,
    };
    try {
      onSaved(p ? await api.updateProposal(p.id, data) : await api.createProposal(data), !p);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>{p ? `Edit ${p.number}${p.version > 1 ? ` v${p.version}` : ""}` : "New proposal"}</DialogTitle>
        <DialogDescription>
          Details and pricing go into your template. After saving, open it in the editor to polish the text, then send it.
        </DialogDescription>
      </DialogHeader>

      {options.templates.length === 0 && (
        <Banner tone="warning">No proposal template yet. Create one in Proposals → Settings (a ready-made design is included).</Banner>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField id="pr-title" label="Title" error={errors.title} className="lg:col-span-2">
          <Input id="pr-title" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Website redesign for Acme" autoFocus />
        </FormField>
        <FormField id="pr-tpl" label="Template" error={errors.templateId}>
          <SelectField id="pr-tpl" value={templateId} onChange={setTemplateId} placeholder="Choose a template" options={options.templates.map((t) => ({ value: t.id, label: t.name }))} />
        </FormField>
        <FormField id="pr-client" label="Client" error={errors.clientId} hint="Or choose a deal for a prospect">
          <SelectField
            id="pr-client"
            value={clientId}
            onChange={pickClient}
            options={[{ value: NONE, label: "— (prospect on a deal)" }, ...options.clients.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </FormField>
        <FormField id="pr-deal" label="Deal" hint="Sending moves it to “Proposal sent”; accepting wins it">
          <SelectField
            id="pr-deal"
            value={dealId}
            onChange={pickDeal}
            options={[{ value: NONE, label: "No deal" }, ...dealsShown.map((d) => ({ value: d.id, label: d.clientId ? d.title : `${d.title} (${d.company ?? "prospect"})` }))]}
          />
        </FormField>
        <FormField id="pr-valid" label="Valid until" hint={`Default ${options.settings.validityDays} days after creating`}>
          <Input id="pr-valid" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
        </FormField>
        <FormField id="pr-to" label="Addressed to" hint="The person who decides">
          <Input id="pr-to" value={recipientName} maxLength={100} onChange={(e) => setRecipientName(e.target.value)} />
        </FormField>
        <FormField id="pr-email" label="Their email" error={errors.recipientEmail}>
          <Input id="pr-email" type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} />
        </FormField>
      </div>

      <section className="grid gap-2">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-medium">Pricing</h3>
          <span className="text-xs text-ink-muted">Rates before GST; discount comes off before GST</span>
        </div>
        <div className="hidden grid-cols-[1.6rem_1fr_5rem_5rem_7rem_5rem_5.5rem_7rem_4.5rem] gap-2 px-1 text-xs text-ink-muted lg:grid">
          <span>#</span>
          <span>Item</span>
          <span className="text-right">Qty</span>
          <span>Unit</span>
          <span className="text-right">Rate (₹)</span>
          <span className="text-right">Disc. %</span>
          <span>GST</span>
          <span className="text-right">Amount</span>
          <span />
        </div>
        {rows.map((r, i) => {
          const line = r.description.trim() ? priceItems([toItem(r)]).lines[0] : null;
          return (
            <div key={r.key} className="grid gap-2 rounded-xl border border-border p-2 lg:grid-cols-[1.6rem_1fr_5rem_5rem_7rem_5rem_5.5rem_7rem_4.5rem] lg:items-start lg:border-0 lg:p-0">
              <span className="hidden pt-2 text-xs text-ink-subtle lg:block">{i + 1}</span>
              <div className="grid gap-1">
                <Input aria-label="Item" value={r.description} maxLength={200} onChange={(e) => set(r.key, { description: e.target.value })} placeholder="e.g. UI design" />
                <Textarea aria-label="Details" rows={1} value={r.details} maxLength={1000} onChange={(e) => set(r.key, { details: e.target.value })} placeholder="Details (optional)" className="min-h-8 text-xs" />
              </div>
              <div className="grid gap-0.5">
                <Input aria-label="Quantity" inputMode="decimal" className="text-right" value={r.quantity} onChange={(e) => set(r.key, { quantity: e.target.value.replace(/[^\d.]/g, "") })} aria-invalid={!!errors[`q${r.key}`]} />
                {errors[`q${r.key}`] && <span className="text-right text-xs text-red-600">{errors[`q${r.key}`]}</span>}
              </div>
              <Input aria-label="Unit" value={r.unit} maxLength={20} onChange={(e) => set(r.key, { unit: e.target.value })} placeholder="hrs" />
              <Input aria-label="Rate" inputMode="decimal" className="text-right" value={r.rate} onChange={(e) => set(r.key, { rate: e.target.value.replace(/[^\d.]/g, "") })} placeholder="0" />
              <Input aria-label="Discount %" inputMode="decimal" className="text-right" value={r.discountPct} onChange={(e) => set(r.key, { discountPct: e.target.value.replace(/[^\d.]/g, "") })} placeholder="0" />
              <SelectField aria-label="GST" value={r.gstRate} onChange={(v) => set(r.key, { gstRate: v })} options={[...new Set([...GST_RATES, Number(r.gstRate)])].sort((a, b) => a - b).map((g) => ({ value: String(g), label: `${g}%` }))} />
              <p className="py-2 text-right text-sm tabular-nums">{line ? inr(line.taxable) : "—"}</p>
              <span className="flex justify-end">
                <Button type="button" variant="ghost" size="icon-xs" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </Button>
                <Button type="button" variant="ghost" size="icon-xs" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown />
                </Button>
                <Button type="button" variant="ghost" size="icon-xs" aria-label="Remove item" disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                  <Trash2 />
                </Button>
              </span>
            </div>
          );
        })}
        {errors.items && <p className="text-xs text-red-600">{errors.items}</p>}
        <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => setRows((rs) => [...rs, row()])}>
          <Plus /> Add item
        </Button>
        <dl className="ml-auto grid w-full max-w-xs gap-1 rounded-xl bg-surface p-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-muted">Subtotal</dt>
            <dd className="tabular-nums">{inr(priced.subtotal)}</dd>
          </div>
          {priced.discountTotal > 0 && (
            <div className="flex justify-between">
              <dt className="text-ink-muted">Discount</dt>
              <dd className="tabular-nums">− {inr(priced.discountTotal)}</dd>
            </div>
          )}
          {priced.taxByRate.map((t) => (
            <div key={t.rate} className="flex justify-between">
              <dt className="text-ink-muted">GST @ {t.rate}%</dt>
              <dd className="tabular-nums">{inr(t.amount)}</dd>
            </div>
          ))}
          <div className="mt-1 flex justify-between border-t border-border pt-1 font-medium">
            <dt>Total</dt>
            <dd className="tabular-nums">{inr(priced.total)}</dd>
          </div>
        </dl>
      </section>

      {confirmRebuild && (
        <Banner tone="warning" className="justify-between">
          <span>The text was edited in the editor. Saving rebuilds the document from the template with these details and prices, so those edits are lost.</span>
          <span className="flex gap-2">
            <Button type="button" size="sm" variant="outline" className="bg-white" onClick={() => setConfirmRebuild(false)}>
              Keep my edits
            </Button>
            <Button type="button" size="sm" onClick={() => void submit(true)}>
              Rebuild
            </Button>
          </span>
        </Banner>
      )}
      {formError && <Banner tone="error">{formError}</Banner>}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || options.templates.length === 0}>
          {pending && <Loader2 className="animate-spin" />}
          {p ? "Save" : "Create proposal"}
        </Button>
      </DialogFooter>
    </form>
  );
}
