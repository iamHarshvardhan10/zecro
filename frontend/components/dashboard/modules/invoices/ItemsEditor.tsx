"use client";

import { Plus, Trash2 } from "lucide-react";

import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { InvoiceItem } from "@/types/invoices";

import { GST_RATES, inr, priceInvoice } from "./invoiceOptions";

/** A line being edited: numbers kept as typed. */
export type ItemRow = { key: number; description: string; details: string; hsn: string; quantity: string; unit: string; rate: string; discountPct: string; gstRate: string };

let nextKey = 0;
export const itemRow = (i?: Partial<InvoiceItem>): ItemRow => ({
  key: ++nextKey,
  description: i?.description ?? "",
  details: i?.details ?? "",
  hsn: i?.hsn ?? "",
  quantity: String(i?.quantity ?? 1),
  unit: i?.unit ?? "",
  rate: i?.rate != null ? String(i.rate) : "",
  discountPct: i?.discountPct ? String(i.discountPct) : "",
  gstRate: String(i?.gstRate ?? 18),
});
export const toItem = (r: ItemRow): InvoiceItem => ({
  description: r.description.trim(),
  details: r.details.trim() || null,
  hsn: r.hsn.trim() || null,
  quantity: Number(r.quantity) || 0,
  unit: r.unit.trim() || null,
  rate: Number(r.rate) || 0,
  discountPct: Number(r.discountPct) || 0,
  gstRate: Number(r.gstRate) || 0,
});
export const rowsToItems = (rows: ItemRow[]) => rows.filter((r) => r.description.trim()).map(toItem);

/** Line items with HSN/SAC, discount and GST; totals below show CGST+SGST or IGST. */
export function ItemsEditor({ rows, onChange, intra, error }: { rows: ItemRow[]; onChange: (rows: ItemRow[]) => void; intra: boolean; error?: string }) {
  const set = (key: number, patch: Partial<ItemRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const p = priceInvoice(rowsToItems(rows), intra);
  const decimal = (v: string) => v.replace(/[^\d.]/g, "");

  return (
    <div className="grid gap-2">
      <div className="hidden grid-cols-[1fr_6rem_4.5rem_4.5rem_7rem_4.5rem_5.5rem_7rem_2rem] gap-2 px-1 text-xs text-ink-muted lg:grid">
        <span>Item</span>
        <span>HSN/SAC</span>
        <span className="text-right">Qty</span>
        <span>Unit</span>
        <span className="text-right">Rate (₹)</span>
        <span className="text-right">Disc %</span>
        <span>GST</span>
        <span className="text-right">Taxable</span>
        <span />
      </div>
      {rows.map((r) => {
        const line = r.description.trim() ? priceInvoice([toItem(r)], intra).lines[0] : null;
        return (
          <div key={r.key} className="grid gap-2 rounded-xl border border-border p-2 lg:grid-cols-[1fr_6rem_4.5rem_4.5rem_7rem_4.5rem_5.5rem_7rem_2rem] lg:items-start lg:border-0 lg:p-0">
            <div className="grid gap-1">
              <Input aria-label="Item" value={r.description} maxLength={200} onChange={(e) => set(r.key, { description: e.target.value })} placeholder="e.g. Website design" />
              <Input aria-label="Details" value={r.details} maxLength={1000} onChange={(e) => set(r.key, { details: e.target.value })} placeholder="Details (optional)" className="h-7 text-xs" />
            </div>
            <Input aria-label="HSN/SAC" inputMode="numeric" value={r.hsn} maxLength={8} onChange={(e) => set(r.key, { hsn: e.target.value.replace(/\D/g, "") })} placeholder="998314" />
            <Input aria-label="Quantity" inputMode="decimal" className="text-right" value={r.quantity} onChange={(e) => set(r.key, { quantity: decimal(e.target.value) })} />
            <Input aria-label="Unit" value={r.unit} maxLength={20} onChange={(e) => set(r.key, { unit: e.target.value })} placeholder="nos" />
            <Input aria-label="Rate" inputMode="decimal" className="text-right" value={r.rate} onChange={(e) => set(r.key, { rate: decimal(e.target.value) })} placeholder="0" />
            <Input aria-label="Discount %" inputMode="decimal" className="text-right" value={r.discountPct} onChange={(e) => set(r.key, { discountPct: decimal(e.target.value) })} placeholder="0" />
            <SelectField
              aria-label="GST"
              value={r.gstRate}
              onChange={(v) => set(r.key, { gstRate: v })}
              options={[...new Set([...GST_RATES, Number(r.gstRate)])].sort((a, b) => a - b).map((g) => ({ value: String(g), label: `${g}%` }))}
            />
            <p className="py-2 text-right text-sm tabular-nums">{line ? inr(line.taxable) : "—"}</p>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove item" disabled={rows.length === 1} onClick={() => onChange(rows.filter((x) => x.key !== r.key))}>
              <Trash2 />
            </Button>
          </div>
        );
      })}
      {error && <p className="text-xs text-red-600">{error}</p>}
      <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => onChange([...rows, itemRow()])}>
        <Plus /> Add item
      </Button>
      <dl className="ml-auto grid w-full max-w-xs gap-1 rounded-xl bg-surface p-3 text-sm">
        {p.discountTotal > 0 && (
          <div className="flex justify-between">
            <dt className="text-ink-muted">Discount</dt>
            <dd className="tabular-nums">− {inr(p.discountTotal)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-ink-muted">Taxable value</dt>
          <dd className="tabular-nums">{inr(p.taxableTotal)}</dd>
        </div>
        {intra ? (
          <>
            <div className="flex justify-between">
              <dt className="text-ink-muted">CGST</dt>
              <dd className="tabular-nums">{inr(p.cgst)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-muted">SGST</dt>
              <dd className="tabular-nums">{inr(p.sgst)}</dd>
            </div>
          </>
        ) : (
          <div className="flex justify-between">
            <dt className="text-ink-muted">IGST</dt>
            <dd className="tabular-nums">{inr(p.igst)}</dd>
          </div>
        )}
        {p.roundOff !== 0 && (
          <div className="flex justify-between text-xs">
            <dt className="text-ink-muted">Round off</dt>
            <dd className="tabular-nums">{p.roundOff > 0 ? "+" : "−"} {Math.abs(p.roundOff).toFixed(2)}</dd>
          </div>
        )}
        <div className="mt-1 flex justify-between border-t border-border pt-1 font-medium">
          <dt>Total</dt>
          <dd className="tabular-nums">{inr(p.total)}</dd>
        </div>
      </dl>
    </div>
  );
}
