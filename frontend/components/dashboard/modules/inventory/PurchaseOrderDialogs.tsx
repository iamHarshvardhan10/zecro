"use client";

import { Loader2, Send } from "lucide-react";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { PurchaseOrder } from "@/types/inventory";

import { decimalInput, errorMessage, qty } from "./inventoryOptions";
import { Banner } from "./shared";

// ---------- Receive ----------

type ReceiveProps = { order: PurchaseOrder | null; onOpenChange: (open: boolean) => void; onDone: (order: PurchaseOrder, message: string) => void };

export function ReceiveDialog(props: ReceiveProps) {
  return (
    <Dialog open={!!props.order} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        {props.order && <ReceiveForm {...props} order={props.order} />}
      </DialogContent>
    </Dialog>
  );
}

type LineInput = { quantity: string; batchNo: string; expiryDate: string; serials: string };

function ReceiveForm({ order, onOpenChange, onDone }: ReceiveProps & { order: PurchaseOrder }) {
  const open = order.lines.filter((l) => l.quantity - l.receivedQty > 1e-9);
  const [inputs, setInputs] = useState<Record<string, LineInput>>(() =>
    Object.fromEntries(open.map((l) => [l.id, { quantity: String(Math.round((l.quantity - l.receivedQty) * 1000) / 1000), batchNo: "", expiryDate: "", serials: "" }])),
  );
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const set = (id: string, patch: Partial<LineInput>) => setInputs((s) => ({ ...s, [id]: { ...s[id], ...patch } }));

  const submit = async () => {
    const errs: Record<string, string> = {};
    for (const l of open) {
      const v = inputs[l.id];
      const q = Number(v.quantity || 0);
      const outstanding = l.quantity - l.receivedQty;
      if (!Number.isFinite(q) || q < 0) errs[l.id] = "Enter a quantity";
      else if (q > outstanding + 1e-9) errs[l.id] = `At most ${qty(outstanding)}`;
      else if (l.item.kind === "asset" && !Number.isInteger(q)) errs[l.id] = "Whole units";
      else if (q > 0 && l.item.trackBatches && !v.batchNo.trim()) errs[`b-${l.id}`] = "Batch number needed";
      const serials = v.serials.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
      if (l.item.kind === "asset" && serials.length > q) errs[`s-${l.id}`] = `${serials.length} serials for ${q} units`;
    }
    if (!open.some((l) => Number(inputs[l.id].quantity) > 0)) errs.form = "Enter the quantity received for at least one item";
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      const saved = await api.receivePurchaseOrder(order.id, {
        reference: reference.trim() || null,
        note: note.trim() || null,
        lines: open
          .filter((l) => Number(inputs[l.id].quantity) > 0)
          .map((l) => {
            const v = inputs[l.id];
            return {
              lineId: l.id,
              quantity: Number(v.quantity),
              batchNo: l.item.trackBatches ? v.batchNo.trim() : null,
              expiryDate: l.item.trackBatches && v.expiryDate ? v.expiryDate : null,
              serialNumbers: l.item.kind === "asset" ? v.serials.split(/[\n,]/).map((s) => s.trim()).filter(Boolean) : undefined,
            };
          }),
      });
      onDone(saved, saved.status === "received" ? `${order.number} fully received` : `Delivery recorded on ${order.number}`);
      onOpenChange(false);
    } catch (err) {
      setFormError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Receive delivery · {order.number}</DialogTitle>
        <DialogDescription>
          Stock goes into {order.location.name}. Asset items become units you can give to people; add their serial numbers if you have them. Lower a
          quantity if only part arrived; the rest stays on order.
        </DialogDescription>
      </DialogHeader>

      <ul className="grid gap-3">
        {open.map((l) => {
          const v = inputs[l.id];
          return (
            <li key={l.id} className="grid gap-3 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{l.item.name}</p>
                  <p className="text-xs text-ink-subtle">
                    {l.item.sku} · ordered {qty(l.quantity)} {l.item.unit}
                    {l.receivedQty > 0 ? `, ${qty(l.receivedQty)} already received` : ""}
                  </p>
                </div>
                <FormField id={`rq-${l.id}`} label={`Received now (${l.item.unit})`} error={errors[l.id]} className="w-40">
                  <Input id={`rq-${l.id}`} inputMode="decimal" className="text-right" value={v.quantity} onChange={(e) => set(l.id, { quantity: decimalInput(e.target.value) })} />
                </FormField>
              </div>
              {l.item.trackBatches && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id={`rb-${l.id}`} label="Batch number" error={errors[`b-${l.id}`]}>
                    <Input id={`rb-${l.id}`} value={v.batchNo} maxLength={60} onChange={(e) => set(l.id, { batchNo: e.target.value })} />
                  </FormField>
                  <FormField id={`re-${l.id}`} label="Expiry date">
                    <Input id={`re-${l.id}`} type="date" value={v.expiryDate} onChange={(e) => set(l.id, { expiryDate: e.target.value })} />
                  </FormField>
                </div>
              )}
              {l.item.kind === "asset" && (
                <FormField id={`rs-${l.id}`} label="Serial numbers (optional)" hint="One per line, or comma-separated" error={errors[`s-${l.id}`]}>
                  <Textarea id={`rs-${l.id}`} rows={2} value={v.serials} onChange={(e) => set(l.id, { serials: e.target.value })} />
                </FormField>
              )}
            </li>
          );
        })}
      </ul>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id="rcv-ref" label="Supplier invoice / challan no.">
          <Input id="rcv-ref" value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} />
        </FormField>
        <FormField id="rcv-note" label="Note">
          <Input id="rcv-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 2 boxes damaged, returned" />
        </FormField>
      </div>

      {(formError || errors.form) && <Banner tone="error">{formError ?? errors.form}</Banner>}

      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Record delivery
        </Button>
      </DialogFooter>
    </div>
  );
}

// ---------- Email to supplier ----------

type SendProps = {
  order: PurchaseOrder | null;
  senderName: string;
  orgName: string;
  onOpenChange: (open: boolean) => void;
  onDone: (order: PurchaseOrder, message: string, delivered: boolean) => void;
};

export function SendPurchaseOrderDialog(props: SendProps) {
  return (
    <Dialog open={!!props.order} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">{props.order && <SendForm {...props} order={props.order} />}</DialogContent>
    </Dialog>
  );
}

const splitEmails = (s: string) => s.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function SendForm({ order, senderName, orgName, onOpenChange, onDone }: SendProps & { order: PurchaseOrder }) {
  const [to, setTo] = useState(order.supplier.email ?? "");
  const [cc, setCc] = useState("");
  const [message, setMessage] = useState(
    `Dear ${order.supplier.contactName || order.supplier.name},\n\nPlease find attached our purchase order ${order.number}${
      order.expectedDate ? `, to be delivered by ${new Date(`${order.expectedDate}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}` : ""
    }. Kindly confirm receipt and the delivery date.\n\nRegards,\n${senderName}\n${orgName}`,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    const toList = splitEmails(to);
    const ccList = splitEmails(cc);
    if (!toList.length) return setError("Enter the supplier’s email address");
    const bad = [...toList, ...ccList].find((e) => !EMAIL.test(e));
    if (bad) return setError(`“${bad}” isn’t a valid email address`);
    setPending(true);
    setError(null);
    try {
      const r = await api.sendPurchaseOrder(order.id, { to: toList, cc: ccList, message: message.trim() });
      onDone(r.purchaseOrder, r.message, r.delivered);
      if (r.delivered) onOpenChange(false);
      else {
        setError(r.message);
        setPending(false);
      }
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Email {order.number} to {order.supplier.name}</DialogTitle>
        <DialogDescription>Sent from {orgName} with the PO attached as a PDF. Replies come to you.</DialogDescription>
      </DialogHeader>
      <FormField id="send-to" label="To" hint={order.supplier.email ? undefined : "Tip: save the supplier’s email on the Suppliers tab"}>
        <Input id="send-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="orders@supplier.com" />
      </FormField>
      <FormField id="send-cc" label="Cc (optional)">
        <Input id="send-cc" value={cc} onChange={(e) => setCc(e.target.value)} />
      </FormField>
      <FormField id="send-msg" label="Message">
        <Textarea id="send-msg" rows={8} value={message} maxLength={5000} onChange={(e) => setMessage(e.target.value)} />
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
