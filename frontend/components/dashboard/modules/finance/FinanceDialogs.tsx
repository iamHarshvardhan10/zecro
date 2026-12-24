"use client";

import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { Expense, FinanceOptions, PaymentMode, VendorBill } from "@/types/finance";

import { PAYMENT_MODES, inr, todayIso } from "./financeFormat";

const NONE = "none";
const GST_RATES = [0, 5, 12, 18, 28];
const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

/** Client and project pickers: choosing a project sets its client. */
function ClientProject({
  options,
  clientId,
  projectId,
  onChange,
}: {
  options: FinanceOptions;
  clientId: string;
  projectId: string;
  onChange: (clientId: string, projectId: string) => void;
}) {
  const projects = options.projects.filter((p) => clientId === NONE || p.clientId === clientId || !p.clientId);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormField id="f-client" label="Client">
        <SelectField
          id="f-client"
          value={clientId}
          onChange={(v) => onChange(v, projectId !== NONE && options.projects.find((p) => p.id === projectId)?.clientId !== v ? NONE : projectId)}
          options={[{ value: NONE, label: "No client (company cost)" }, ...options.clients.map((c) => ({ value: c.id, label: c.name }))]}
        />
      </FormField>
      <FormField id="f-project" label="Project">
        <SelectField
          id="f-project"
          value={projectId}
          onChange={(v) => onChange(v === NONE ? clientId : (options.projects.find((p) => p.id === v)?.clientId ?? clientId), v)}
          options={[{ value: NONE, label: "No project" }, ...projects.map((p) => ({ value: p.id, label: p.clientName ? `${p.name} · ${p.clientName}` : p.name }))]}
        />
      </FormField>
    </div>
  );
}

/** Amount before GST, with a GST rate or a typed GST amount. */
function AmountFields({ amount, gst, onAmount, onGst }: { amount: string; gst: string; onAmount: (v: string) => void; onGst: (v: string) => void }) {
  const base = Number(amount) || 0;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <FormField id="f-amount" label="Amount (before GST)">
        <Input id="f-amount" type="number" min={0} step="0.01" value={amount} onChange={(e) => onAmount(e.target.value)} placeholder="0" />
      </FormField>
      <FormField id="f-gst" label="GST" hint="Input tax on the bill">
        <div className="flex gap-1">
          <Input id="f-gst" type="number" min={0} step="0.01" value={gst} onChange={(e) => onGst(e.target.value)} placeholder="0" />
        </div>
      </FormField>
      <div className="space-y-1.5">
        <p className="text-sm text-ink">Quick GST</p>
        <div className="flex flex-wrap gap-1">
          {GST_RATES.map((r) => (
            <button key={r} type="button" onClick={() => onGst(String(Math.round(base * r) / 100))} className="rounded-full border border-border px-2 py-0.5 text-xs text-ink-muted hover:bg-surface hover:text-ink">
              {r}%
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-subtle">Total {inr(base + (Number(gst) || 0))}</p>
      </div>
    </div>
  );
}

function FilePicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  return (
    <div className="space-y-2">
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-ink-muted hover:bg-surface">
        <Paperclip className="size-4" /> Attach receipt / bill (photo or PDF, 10 MB)
        <input
          type="file"
          accept="image/*,application/pdf"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) onChange([...files, ...Array.from(e.target.files)].slice(0, 10));
            e.target.value = "";
          }}
        />
      </label>
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`} className="flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs">
              <FileText className="size-3" /> {f.name}
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Expense / claim ----------

export function ExpenseDialog({
  open,
  onOpenChange,
  options,
  expense,
  asCompany,
  defaults,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: FinanceOptions;
  expense?: Expense;
  /** Record a company expense (finance) rather than a claim. */
  asCompany?: boolean;
  defaults?: { clientId?: string; projectId?: string };
  onSaved: (expense: Expense) => void;
}) {
  const [date, setDate] = useState(expense?.date ?? todayIso());
  const [description, setDescription] = useState(expense?.description ?? "");
  const [vendor, setVendor] = useState(expense?.vendor ?? "");
  const [category, setCategory] = useState(expense?.category ?? "travel");
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [gst, setGst] = useState(expense ? String(expense.gstAmount || "") : "");
  const [clientId, setClientId] = useState(expense?.client?.id ?? defaults?.clientId ?? NONE);
  const [projectId, setProjectId] = useState(expense?.project?.id ?? defaults?.projectId ?? NONE);
  const [billable, setBillable] = useState(expense?.billable ?? false);
  const [mode, setMode] = useState<PaymentMode | typeof NONE>(expense?.paymentMode ?? NONE);
  const [reference, setReference] = useState(expense?.reference ?? "");
  const [notes, setNotes] = useState(expense?.notes ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const company = expense ? expense.kind === "company" : !!asCompany;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const data = {
        date,
        description,
        vendor: vendor || null,
        category,
        amount: Number(amount),
        gstAmount: Number(gst) || 0,
        clientId: clientId === NONE ? null : clientId,
        projectId: projectId === NONE ? null : projectId,
        billable: billable && clientId !== NONE,
        paymentMode: mode === NONE ? null : mode,
        reference: reference || null,
        notes: notes || null,
      };
      let saved = expense ? await api.updateExpense(expense.id, data) : await api.createExpense({ ...data, kind: company ? "company" : "claim" });
      for (const f of files) await api.uploadReceipt(saved.id, f);
      if (files.length) saved = { ...saved, receipts: [...saved.receipts, ...files.map((f, i) => ({ id: `new-${i}`, name: f.name, contentType: f.type, size: f.size }))] };
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{expense ? "Edit expense" : company ? "Record an expense" : "Claim an expense"}</DialogTitle>
          <DialogDescription>
            {company ? "Money the company spent. Tag the client and project it was for, so it counts in their profit." : "Something you paid for the company. It's reimbursed once approved."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="f-date" label="Date">
              <Input id="f-date" type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
            </FormField>
            <FormField id="f-cat" label="Category" className="sm:col-span-2">
              <SelectField id="f-cat" value={category} onChange={setCategory} options={options.categories.map((c) => ({ value: c.key, label: c.label }))} />
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="f-desc" label="What for">
              <Input id="f-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Cab to client site" maxLength={300} />
            </FormField>
            <FormField id="f-vendor" label="Paid to (optional)">
              <Input id="f-vendor" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="e.g. Uber" maxLength={200} />
            </FormField>
          </div>
          <AmountFields amount={amount} gst={gst} onAmount={setAmount} onGst={setGst} />
          <ClientProject
            options={options}
            clientId={clientId}
            projectId={projectId}
            onChange={(c, p) => {
              setClientId(c);
              setProjectId(p);
            }}
          />
          <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
            <span>
              Billable to the client
              <span className="block text-xs text-ink-muted">Finance can add it to the client&apos;s next invoice.</span>
            </span>
            <Switch checked={billable && clientId !== NONE} disabled={clientId === NONE} onCheckedChange={setBillable} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="f-mode" label="Paid by">
              <SelectField id="f-mode" value={mode} onChange={(v) => setMode(v as PaymentMode | typeof NONE)} options={[{ value: NONE, label: "Not set" }, ...PAYMENT_MODES]} />
            </FormField>
            <FormField id="f-ref" label="Reference (optional)">
              <Input id="f-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Bill / UPI ref" maxLength={100} />
            </FormField>
          </div>
          <FormField id="f-notes" label="Notes (optional)">
            <Textarea id="f-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} />
          </FormField>
          <FilePicker files={files} onChange={setFiles} />
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !description.trim() || !(Number(amount) > 0)}>
            {saving && <Loader2 className="animate-spin" />}
            {expense ? "Save" : company ? "Record expense" : "Submit claim"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Vendor bill ----------

export function BillDialog({
  open,
  onOpenChange,
  options,
  bill,
  defaults,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: FinanceOptions;
  bill?: VendorBill;
  defaults?: { clientId?: string; projectId?: string };
  onSaved: (bill: VendorBill) => void;
}) {
  const [supplierId, setSupplierId] = useState(bill?.supplier?.id ?? NONE);
  const [vendorName, setVendorName] = useState(bill && !bill.supplier ? bill.vendorName : "");
  const [saveSupplier, setSaveSupplier] = useState(true);
  const [billNumber, setBillNumber] = useState(bill?.billNumber ?? "");
  const [billDate, setBillDate] = useState(bill?.billDate ?? todayIso());
  const [dueDate, setDueDate] = useState(bill?.dueDate ?? "");
  const [description, setDescription] = useState(bill?.description ?? "");
  const [category, setCategory] = useState(bill?.category ?? "subcontractor");
  const [amount, setAmount] = useState(bill ? String(bill.subtotal) : "");
  const [gst, setGst] = useState(bill ? String(bill.gstAmount || "") : "");
  const [clientId, setClientId] = useState(bill?.client?.id ?? defaults?.clientId ?? NONE);
  const [projectId, setProjectId] = useState(bill?.project?.id ?? defaults?.projectId ?? NONE);
  const [billable, setBillable] = useState(bill?.billable ?? false);
  const [poId, setPoId] = useState(bill?.purchaseOrder?.id ?? NONE);
  const [notes, setNotes] = useState(bill?.notes ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pos = options.purchaseOrders.filter((p) => supplierId === NONE || p.supplierId === supplierId);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const data = {
        supplierId: supplierId === NONE ? null : supplierId,
        vendorName: supplierId === NONE ? vendorName : null,
        saveSupplier: supplierId === NONE && saveSupplier,
        billNumber: billNumber || null,
        billDate,
        dueDate: dueDate || null,
        description,
        category,
        subtotal: Number(amount),
        gstAmount: Number(gst) || 0,
        clientId: clientId === NONE ? null : clientId,
        projectId: projectId === NONE ? null : projectId,
        billable: billable && clientId !== NONE,
        purchaseOrderId: poId === NONE ? null : poId,
        notes: notes || null,
      };
      const saved = bill ? await api.updateBill(bill.id, data) : await api.createBill(data);
      for (const f of files) await api.uploadBillFile(saved.id, f);
      onSaved(files.length ? await api.bill(saved.id) : saved);
      onOpenChange(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{bill ? "Edit bill" : "Record a vendor bill"}</DialogTitle>
          <DialogDescription>A bill you have to pay: a freelancer, supplier or service. Tag the project it was for to count it in its cost.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="b-supplier" label="From">
              <SelectField
                id="b-supplier"
                value={supplierId}
                onChange={(v) => {
                  setSupplierId(v);
                  setPoId(NONE);
                }}
                options={[{ value: NONE, label: "Someone new (type the name)" }, ...options.suppliers.map((s) => ({ value: s.id, label: s.name }))]}
              />
            </FormField>
            {supplierId === NONE ? (
              <FormField id="b-vendor" label="Vendor name">
                <Input id="b-vendor" value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder="e.g. Rahul (freelance developer)" maxLength={200} />
              </FormField>
            ) : (
              <FormField id="b-po" label="Purchase order (optional)">
                <SelectField
                  id="b-po"
                  value={poId}
                  onChange={(v) => {
                    setPoId(v);
                    const po = options.purchaseOrders.find((p) => p.id === v);
                    if (po && !amount) {
                      setAmount(String(po.subtotal));
                      setGst(String(po.taxTotal));
                    }
                  }}
                  options={[{ value: NONE, label: pos.length ? "Not for a PO" : "No purchase orders" }, ...pos.map((p) => ({ value: p.id, label: `${p.number} · ${inr(p.total)}` }))]}
                />
              </FormField>
            )}
          </div>
          {supplierId === NONE && vendorName && (
            <label className="flex items-center gap-2 text-xs text-ink-muted">
              <Switch checked={saveSupplier} onCheckedChange={setSaveSupplier} /> Save to the supplier list (shared with Inventory)
            </label>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="b-no" label="Their bill no.">
              <Input id="b-no" value={billNumber} onChange={(e) => setBillNumber(e.target.value)} maxLength={60} />
            </FormField>
            <FormField id="b-date" label="Bill date">
              <Input id="b-date" type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
            </FormField>
            <FormField id="b-due" label="Due date">
              <Input id="b-due" type="date" value={dueDate} min={billDate} onChange={(e) => setDueDate(e.target.value)} />
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="b-desc" label="For" className="sm:col-span-2">
              <Input id="b-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Frontend development, Nov" maxLength={300} />
            </FormField>
            <FormField id="b-cat" label="Category">
              <SelectField id="b-cat" value={category} onChange={setCategory} options={options.categories.map((c) => ({ value: c.key, label: c.label }))} />
            </FormField>
          </div>
          <AmountFields amount={amount} gst={gst} onAmount={setAmount} onGst={setGst} />
          <ClientProject
            options={options}
            clientId={clientId}
            projectId={projectId}
            onChange={(c, p) => {
              setClientId(c);
              setProjectId(p);
            }}
          />
          <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
            <span>
              Billable to the client
              <span className="block text-xs text-ink-muted">Pass this cost on to the client on an invoice.</span>
            </span>
            <Switch checked={billable && clientId !== NONE} disabled={clientId === NONE} onCheckedChange={setBillable} />
          </label>
          <FormField id="b-notes" label="Notes (optional)">
            <Textarea id="b-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} />
          </FormField>
          <FilePicker files={files} onChange={setFiles} />
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !description.trim() || !(Number(amount) > 0) || (supplierId === NONE && !vendorName.trim())}>
            {saving && <Loader2 className="animate-spin" />}
            {bill ? "Save" : "Record bill"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Paying a bill ----------

export function PayBillDialog({ bill, onOpenChange, onSaved }: { bill: VendorBill | null; onOpenChange: (open: boolean) => void; onSaved: (bill: VendorBill) => void }) {
  const [date, setDate] = useState(todayIso());
  const [amount, setAmount] = useState(bill ? String(bill.balance) : "");
  const [tds, setTds] = useState("");
  const [mode, setMode] = useState<PaymentMode>("bank_transfer");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!bill) return null;
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onSaved(await api.addBillPayment(bill.id, { date, amount: Number(amount) || 0, tds: Number(tds) || 0, mode, reference: reference || null }));
      onOpenChange(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record a payment</DialogTitle>
          <DialogDescription>
            {bill.vendorName} · {inr(bill.balance)} due
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <FormField id="p-date" label="Paid on">
              <Input id="p-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </FormField>
            <FormField id="p-mode" label="Mode">
              <SelectField id="p-mode" value={mode} onChange={(v) => setMode(v as PaymentMode)} options={PAYMENT_MODES} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="p-amount" label="Amount paid">
              <Input id="p-amount" type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </FormField>
            <FormField id="p-tds" label="TDS deducted" hint="Tax you held back">
              <Input id="p-tds" type="number" min={0} step="0.01" value={tds} onChange={(e) => setTds(e.target.value)} placeholder="0" />
            </FormField>
          </div>
          <FormField id="p-ref" label="Reference (UTR / cheque no.)">
            <Input id="p-ref" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />
          </FormField>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !((Number(amount) || 0) + (Number(tds) || 0) > 0)}>
            {saving && <Loader2 className="animate-spin" />} Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
