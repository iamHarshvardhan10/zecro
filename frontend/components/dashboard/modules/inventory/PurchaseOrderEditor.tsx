"use client";

import { Loader2, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api";
import type { Item, Location, PurchaseOrder, Supplier } from "@/types/inventory";

import { GST_RATES, addDays, decimalInput, errorMessage, inr, qty, today } from "./inventoryOptions";
import { Banner, LocationSelect } from "./shared";

export type PoDraft = { supplierId?: string; lines: { itemId: string; quantity: number }[] };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PurchaseOrder | null; // null = new
  draft?: PoDraft | null; // prefill for a new order (reorder suggestions)
  items: Item[];
  suppliers: Supplier[];
  locations: Location[];
  onSaved: (order: PurchaseOrder) => void;
};

export function PurchaseOrderEditor(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">{props.open && <Editor {...props} />}</DialogContent>
    </Dialog>
  );
}

type LineState = { key: string; id?: string; itemId: string; quantity: string; unitCost: string; gstRate: string; receivedQty: number; description: string };
let nextKey = 0;
const key = () => `l${++nextKey}`;

function Editor({ order, draft, items, suppliers, locations, onOpenChange, onSaved }: Props) {
  const usable = items.filter((i) => !i.archived);
  const itemById = (id: string) => items.find((i) => i.id === id);
  const lineFor = (itemId: string, quantity: number): LineState => {
    const item = itemById(itemId);
    return {
      key: key(),
      itemId,
      quantity: String(quantity),
      unitCost: String(item?.costPrice ?? ""),
      gstRate: String(item?.gstRate ?? 18),
      receivedQty: 0,
      description: "",
    };
  };
  const defaultLoc = (locations.find((l) => l.isDefault && !l.archived) ?? locations.find((l) => !l.archived))?.id ?? "";

  const [supplierId, setSupplierId] = useState(order?.supplier.id ?? draft?.supplierId ?? "");
  const [locationId, setLocationId] = useState(order?.location.id ?? defaultLoc);
  const [orderDate, setOrderDate] = useState(order?.orderDate ?? today());
  const [expectedDate, setExpectedDate] = useState(order?.expectedDate ?? addDays(today(), 7));
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [lines, setLines] = useState<LineState[]>(() =>
    order
      ? order.lines.map((l) => ({
          key: key(),
          id: l.id,
          itemId: l.item.id,
          quantity: String(l.quantity),
          unitCost: String(l.unitCost),
          gstRate: String(l.gstRate),
          receivedQty: l.receivedQty,
          description: l.description ?? "",
        }))
      : draft?.lines.length
        ? draft.lines.filter((l) => itemById(l.itemId)).map((l) => lineFor(l.itemId, l.quantity))
        : [lineFor("", 1)],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const update = (k: string, patch: Partial<LineState>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l)));
  const amounts = lines.map((l) => {
    const base = (Number(l.quantity) || 0) * (Number(l.unitCost) || 0);
    return { base, tax: (base * (Number(l.gstRate) || 0)) / 100 };
  });
  const subtotal = amounts.reduce((s, a) => s + a.base, 0);
  const tax = amounts.reduce((s, a) => s + a.tax, 0);

  const supplierOptions = suppliers.filter((s) => !s.archived || s.id === supplierId).map((s) => ({ value: s.id, label: s.name }));
  const itemOptions = (current: string) =>
    [...usable, ...(current && !usable.some((i) => i.id === current) && itemById(current) ? [itemById(current)!] : [])].map((i) => ({
      value: i.id,
      label: `${i.name} (${i.sku})${i.kind === "asset" ? " · asset" : ""}`,
    }));

  // Adding items from the chosen supplier's catalogue in one go.
  const supplierItems = supplierId ? usable.filter((i) => i.preferredSupplier?.id === supplierId && !lines.some((l) => l.itemId === i.id)) : [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!supplierId) errs.supplierId = "Choose a supplier";
    if (!locationId) errs.locationId = "Choose where it is delivered";
    const filled = lines.filter((l) => l.itemId);
    if (!filled.length) errs.lines = "Add at least one item";
    for (const l of filled) {
      const item = itemById(l.itemId);
      const q = Number(l.quantity);
      if (!Number.isFinite(q) || q <= 0) errs[`q-${l.key}`] = "Above 0";
      else if (item?.kind === "asset" && !Number.isInteger(q)) errs[`q-${l.key}`] = "Whole units";
      else if (q < l.receivedQty) errs[`q-${l.key}`] = `${qty(l.receivedQty)} received`;
      if (l.unitCost.trim() && !Number.isFinite(Number(l.unitCost))) errs[`c-${l.key}`] = "Number";
    }
    if (new Set(filled.map((l) => l.itemId)).size !== filled.length) errs.lines = "An item is on the order twice; combine the lines";
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setPending(true);
    setErrors({});
    setFormError(null);
    const data = {
      supplierId,
      locationId,
      orderDate,
      expectedDate: expectedDate || null,
      notes: notes.trim() || null,
      lines: filled.map((l) => ({
        ...(l.id ? { id: l.id } : {}),
        itemId: l.itemId,
        description: l.description.trim() || null,
        quantity: Number(l.quantity),
        unitCost: l.unitCost.trim() ? Number(l.unitCost) : null,
        gstRate: Number(l.gstRate),
      })),
    };
    try {
      const saved = order ? await api.updatePurchaseOrder(order.id, data) : await api.createPurchaseOrder(data);
      onSaved(saved);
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
        <DialogTitle>{order ? `Edit ${order.number}` : "New purchase order"}</DialogTitle>
        <DialogDescription>Prices are per unit, before GST. The PO number is given when you save.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-4">
        <FormField id="po-supplier" label="Supplier" error={errors.supplierId} className="sm:col-span-2">
          <SelectField id="po-supplier" value={supplierId} onChange={setSupplierId} options={supplierOptions} placeholder="Choose a supplier" />
        </FormField>
        <FormField id="po-loc" label="Deliver to" error={errors.locationId} className="sm:col-span-2">
          <LocationSelect id="po-loc" locations={locations} value={locationId} onChange={setLocationId} disabled={order?.lines.some((l) => l.receivedQty > 0)} />
        </FormField>
        <FormField id="po-date" label="Order date">
          <Input id="po-date" type="date" value={orderDate} onChange={(e) => e.target.value && setOrderDate(e.target.value)} />
        </FormField>
        <FormField id="po-expected" label="Expected delivery">
          <Input id="po-expected" type="date" value={expectedDate ?? ""} min={orderDate} onChange={(e) => setExpectedDate(e.target.value)} />
        </FormField>
      </div>
      {suppliers.length === 0 && <Banner tone="info">Add a supplier on the Suppliers tab first.</Banner>}

      <div className="grid gap-2">
        <div className="hidden grid-cols-[1fr_6rem_7rem_5.5rem_7rem_2rem] gap-2 px-1 text-xs text-ink-muted md:grid">
          <span>Item</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Rate (₹)</span>
          <span>GST</span>
          <span className="text-right">Amount</span>
          <span />
        </div>
        {lines.map((l, i) => {
          const item = itemById(l.itemId);
          return (
            <div key={l.key} className="grid gap-2 rounded-xl border border-border p-2 md:grid-cols-[1fr_6rem_7rem_5.5rem_7rem_2rem] md:items-start md:border-0 md:p-0">
              <div className="grid gap-1">
                <SelectField
                  aria-label="Item"
                  value={l.itemId}
                  onChange={(id) => {
                    const it = itemById(id);
                    update(l.key, { itemId: id, unitCost: String(it?.costPrice ?? ""), gstRate: String(it?.gstRate ?? 18) });
                  }}
                  options={itemOptions(l.itemId)}
                  placeholder="Choose an item"
                  disabled={l.receivedQty > 0}
                />
                {item && (
                  <p className="px-1 text-xs text-ink-subtle">
                    {item.kind === "stock" ? `${qty(item.onHand)} ${item.unit} on hand` : `${item.assets?.total ?? 0} units`}
                    {l.receivedQty > 0 ? ` · ${qty(l.receivedQty)} received` : ""}
                  </p>
                )}
              </div>
              <div className="grid gap-1">
                <Input
                  aria-label="Quantity"
                  inputMode="decimal"
                  className="text-right"
                  value={l.quantity}
                  onChange={(e) => update(l.key, { quantity: decimalInput(e.target.value) })}
                  aria-invalid={!!errors[`q-${l.key}`]}
                />
                {errors[`q-${l.key}`] && <p className="text-right text-xs text-red-600">{errors[`q-${l.key}`]}</p>}
              </div>
              <Input
                aria-label="Rate"
                inputMode="decimal"
                className="text-right"
                value={l.unitCost}
                onChange={(e) => update(l.key, { unitCost: decimalInput(e.target.value) })}
                aria-invalid={!!errors[`c-${l.key}`]}
              />
              <SelectField
                aria-label="GST rate"
                value={l.gstRate}
                onChange={(v) => update(l.key, { gstRate: v })}
                options={[...new Set([...GST_RATES, Number(l.gstRate)])].sort((a, b) => a - b).map((r) => ({ value: String(r), label: `${r}%` }))}
              />
              <p className="py-2 text-right text-sm tabular-nums">{inr(Math.round(amounts[i].base * 100) / 100)}</p>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="justify-self-end"
                aria-label="Remove line"
                disabled={lines.length === 1 || l.receivedQty > 0}
                onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
              >
                <Trash2 />
              </Button>
            </div>
          );
        })}
        {errors.lines && <p className="text-xs text-red-600">{errors.lines}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setLines((ls) => [...ls, lineFor("", 1)])}>
            <Plus /> Add line
          </Button>
          {supplierItems.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setLines((ls) => [
                  ...ls.filter((l) => l.itemId),
                  ...supplierItems.map((it) => lineFor(it.id, it.reorderQty || 1)),
                ])
              }
            >
              <Plus /> Add this supplier’s {supplierItems.length} other item{supplierItems.length === 1 ? "" : "s"}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_16rem]">
        <FormField id="po-notes" label="Notes for the supplier" hint="Printed on the PO, e.g. delivery instructions">
          <Textarea id="po-notes" rows={3} value={notes} maxLength={3000} onChange={(e) => setNotes(e.target.value)} />
        </FormField>
        <dl className="grid content-start gap-1 rounded-xl bg-surface p-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-muted">Subtotal</dt>
            <dd className="tabular-nums">{inr(Math.round(subtotal * 100) / 100)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-muted">GST</dt>
            <dd className="tabular-nums">{inr(Math.round(tax * 100) / 100)}</dd>
          </div>
          <div className="mt-1 flex justify-between border-t border-border pt-1 font-medium">
            <dt>Total</dt>
            <dd className="tabular-nums">{inr(Math.round((subtotal + tax) * 100) / 100)}</dd>
          </div>
        </dl>
      </div>

      {formError && <Banner tone="error">{formError}</Banner>}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {order ? "Save changes" : "Save as draft"}
        </Button>
      </DialogFooter>
    </form>
  );
}
