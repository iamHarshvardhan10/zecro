"use client";

import { Loader2, Send } from "lucide-react";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { InvoiceDetail, PaymentMode } from "@/types/invoices";

import { Banner } from "../inventory/shared";
import { ItemsEditor, itemRow, rowsToItems, type ItemRow } from "./ItemsEditor";
import { PAYMENT_MODES, errorMessage, fmtDate, inr, todayIso } from "./invoiceOptions";

const splitEmails = (s: string) => s.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Shell({ open, onOpenChange, wide, children }: { open: boolean; onOpenChange: (o: boolean) => void; wide?: boolean; children: React.ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`max-h-[calc(100dvh-2rem)] overflow-y-auto ${wide ? "sm:max-w-5xl" : "sm:max-w-lg"}`}>{open && children}</DialogContent>
    </Dialog>
  );
}

type Done = (i: InvoiceDetail, msg: string, ok?: boolean) => void;

// ---------- Send ----------

export function SendInvoiceDialog({ invoice, onOpenChange, onDone }: { invoice: InvoiceDetail | null; onOpenChange: (o: boolean) => void; onDone: Done }) {
  return <Shell open={!!invoice} onOpenChange={onOpenChange}>{invoice && <SendForm invoice={invoice} onOpenChange={onOpenChange} onDone={onDone} />}</Shell>;
}

function SendForm({ invoice: i, onOpenChange, onDone }: { invoice: InvoiceDetail; onOpenChange: (o: boolean) => void; onDone: Done }) {
  const session = useSession();
  const first = i.buyer.contactName?.split(" ")[0];
  const [to, setTo] = useState(i.billingEmails.join(", "));
  const [cc, setCc] = useState("");
  const [message, setMessage] = useState(
    `${first ? `Dear ${first},` : "Hello,"}\n\nPlease find attached ${i.number ? `invoice ${i.number}` : "our invoice"}${i.title ? ` for ${i.title}` : ""}, due on ${fmtDate(i.dueDate)}.\n\nThank you for your business.\n\nRegards,\n${session.user.name}\n${session.organization.name}`,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submit = async () => {
    const toList = splitEmails(to);
    const ccList = splitEmails(cc);
    if (!toList.length) return setError("Enter the client’s email");
    const bad = [...toList, ...ccList].find((e) => !EMAIL.test(e));
    if (bad) return setError(`“${bad}” isn’t a valid email address`);
    setPending(true);
    setError(null);
    try {
      const r = await api.sendInvoice(i.id, { to: toList, cc: ccList, message: message.trim() });
      onDone(r.invoice, r.message, r.delivered);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{i.status === "draft" ? "Issue & send" : `Send ${i.number} again`}</DialogTitle>
        <DialogDescription>
          {inr(i.total)} to {i.client?.name}. {i.status === "draft" ? "Sending gives it its invoice number and locks it. " : ""}The PDF is attached, with your bank / UPI details and a link to view it online.
        </DialogDescription>
      </DialogHeader>
      <FormField id="is-to" label="To" hint={i.billingEmails.length ? undefined : "No email on the client yet; it’s saved for next time if you add it in the CRM."}>
        <Input id="is-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="accounts@client.com" />
      </FormField>
      <FormField id="is-cc" label="Cc (optional)">
        <Input id="is-cc" value={cc} onChange={(e) => setCc(e.target.value)} />
      </FormField>
      <FormField id="is-msg" label="Message">
        <Textarea id="is-msg" rows={7} value={message} maxLength={5000} onChange={(e) => setMessage(e.target.value)} />
      </FormField>
      {error && <Banner tone="error">{error}</Banner>}
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />} Send
        </Button>
      </DialogFooter>
    </div>
  );
}

// ---------- Payment ----------

export function PaymentDialog({ invoice, onOpenChange, onDone }: { invoice: InvoiceDetail | null; onOpenChange: (o: boolean) => void; onDone: Done }) {
  return <Shell open={!!invoice} onOpenChange={onOpenChange}>{invoice && <PaymentForm invoice={invoice} onOpenChange={onOpenChange} onDone={onDone} />}</Shell>;
}

function PaymentForm({ invoice: i, onOpenChange, onDone }: { invoice: InvoiceDetail; onOpenChange: (o: boolean) => void; onDone: Done }) {
  const [date, setDate] = useState(todayIso());
  const [amount, setAmount] = useState(String(i.balance));
  const [tds, setTds] = useState("");
  const [mode, setMode] = useState<PaymentMode>("bank_transfer");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const a = Number(amount) || 0;
  const t = Number(tds) || 0;
  const left = Math.round((i.balance - a - t) * 100) / 100;

  // TDS on services is usually 2% (194J technical) or 10% (194J professional) of the taxable value.
  const suggestTds = (pct: number) => {
    const x = Math.round(((i.taxableTotal * pct) / 100) * 100) / 100;
    setTds(String(x));
    setAmount(String(Math.max(0, Math.round((i.balance - x) * 100) / 100)));
  };

  const submit = async () => {
    if (a + t <= 0) return setError("Enter the amount received");
    setPending(true);
    setError(null);
    try {
      const next = await api.addInvoicePayment(i.id, { date, amount: a, tds: t, mode, reference: reference.trim() || null, note: note.trim() || null });
      onDone(next, next.status === "paid" ? `${i.number} is fully paid` : `Payment recorded; ${inr(next.balance)} still due`);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Record payment · {i.number}</DialogTitle>
        <DialogDescription>
          {inr(i.balance)} due of {inr(i.total)}. If the client deducted TDS, enter it separately: it counts as paid.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="pm-amount" label="Amount received (₹)">
          <Input id="pm-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} autoFocus />
        </FormField>
        <FormField id="pm-tds" label="TDS deducted (₹)" hint="Optional">
          <Input id="pm-tds" inputMode="decimal" value={tds} onChange={(e) => setTds(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" />
        </FormField>
        <div className="flex gap-2 sm:col-span-2">
          <Button type="button" size="sm" variant="ghost" onClick={() => suggestTds(2)}>
            TDS 2%
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => suggestTds(10)}>
            TDS 10%
          </Button>
          <span className={`ml-auto self-center text-xs ${left < -0.5 ? "text-red-600" : "text-ink-muted"}`}>{left > 0.005 ? `${inr(left)} will still be due` : left < -0.5 ? "More than what’s due" : "Clears the invoice"}</span>
        </div>
        <FormField id="pm-date" label="Received on">
          <Input id="pm-date" type="date" max={todayIso()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </FormField>
        <FormField id="pm-mode" label="Mode">
          <SelectField id="pm-mode" value={mode} onChange={setMode} options={PAYMENT_MODES} />
        </FormField>
        <FormField id="pm-ref" label="Reference" hint="UTR, cheque no.">
          <Input id="pm-ref" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
        </FormField>
        <FormField id="pm-note" label="Note">
          <Input id="pm-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </FormField>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={pending || left < -0.5}>
          {pending && <Loader2 className="animate-spin" />}
          Record payment
        </Button>
      </DialogFooter>
    </div>
  );
}

// ---------- Credit note ----------

export function CreditNoteDialog({ invoice, onOpenChange, onDone }: { invoice: InvoiceDetail | null; onOpenChange: (o: boolean) => void; onDone: Done }) {
  return (
    <Shell open={!!invoice} onOpenChange={onOpenChange} wide>
      {invoice && <CreditForm invoice={invoice} onOpenChange={onOpenChange} onDone={onDone} />}
    </Shell>
  );
}

function CreditForm({ invoice: i, onOpenChange, onDone }: { invoice: InvoiceDetail; onOpenChange: (o: boolean) => void; onDone: Done }) {
  const [full, setFull] = useState(i.paid === 0 && i.credited === 0);
  const [reason, setReason] = useState("");
  const [rows, setRows] = useState<ItemRow[]>(() => [itemRow({ description: "", gstRate: i.lines[0]?.gstRate ?? 18, hsn: i.lines[0]?.hsn ?? null })]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submit = async () => {
    if (reason.trim().length < 2) return setError("Give a reason");
    const items = rowsToItems(rows);
    if (!full && !items.length) return setError("Add what is being credited");
    setPending(true);
    setError(null);
    try {
      const next = await api.createCreditNote(i.id, { reason: reason.trim(), full, items: full ? undefined : items });
      onDone(next, next.status === "cancelled" ? `${i.number} cancelled with a credit note` : `Credit note issued; ${inr(next.balance)} now due`);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Credit note against {i.number}</DialogTitle>
        <DialogDescription>
          Reduces what the client owes, with the GST reversed the same way as the invoice ({i.intra ? "CGST + SGST" : "IGST"}). Credit the whole invoice to cancel it.
        </DialogDescription>
      </DialogHeader>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={full} onCheckedChange={setFull} /> Credit everything that’s left ({inr(i.total - i.credited)})
        {full && i.paid === 0 && <span className="text-xs text-ink-muted">· the invoice will be cancelled</span>}
      </label>
      <FormField id="cn-reason" label="Reason">
        <Input id="cn-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder={full ? "e.g. Raised by mistake" : "e.g. Discount agreed after delivery"} autoFocus />
      </FormField>
      {!full && <ItemsEditor rows={rows} onChange={setRows} intra={i.intra} />}
      {error && <Banner tone="error">{error}</Banner>}
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button variant={full ? "destructive" : "default"} onClick={() => void submit()} disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Issue credit note
        </Button>
      </DialogFooter>
    </div>
  );
}

// ---------- From a proposal ----------

export function FromProposalDialog({
  proposal,
  onOpenChange,
  onDone,
}: {
  proposal: { id: string; number: string; title: string; value: number; invoiced?: number } | null;
  onOpenChange: (o: boolean) => void;
  onDone: (i: InvoiceDetail) => void;
}) {
  const [percent, setPercent] = useState("100");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <Shell open={!!proposal} onOpenChange={onOpenChange}>
      {proposal && (
        <div className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Invoice {proposal.number}</DialogTitle>
            <DialogDescription>
              {proposal.title} · {inr(proposal.value)} incl. GST{proposal.invoiced ? ` · ${inr(proposal.invoiced)} invoiced so far` : ""}. Makes a draft with the proposal’s items.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {[25, 30, 40, 50, 100].map((p) => (
              <Button key={p} type="button" size="sm" variant={percent === String(p) ? "default" : "outline"} onClick={() => setPercent(String(p))}>
                {p === 100 ? "Full amount" : `${p}% advance`}
              </Button>
            ))}
          </div>
          <FormField id="fp-pct" label="Percentage to invoice">
            <Input id="fp-pct" inputMode="numeric" className="w-28" value={percent} onChange={(e) => setPercent(e.target.value.replace(/\D/g, "").slice(0, 3))} />
          </FormField>
          <p className="text-sm">≈ {inr(Math.round((proposal.value * (Number(percent) || 0)) / 100))}</p>
          {error && <Banner tone="error">{error}</Banner>}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              disabled={pending || !(Number(percent) >= 1 && Number(percent) <= 100)}
              onClick={async () => {
                setPending(true);
                setError(null);
                try {
                  onDone(await api.invoiceFromProposal(proposal.id, Number(percent)));
                  onOpenChange(false);
                } catch (err) {
                  setError(errorMessage(err));
                } finally {
                  setPending(false);
                }
              }}
            >
              {pending && <Loader2 className="animate-spin" />}
              Make draft invoice
            </Button>
          </DialogFooter>
        </div>
      )}
    </Shell>
  );
}
