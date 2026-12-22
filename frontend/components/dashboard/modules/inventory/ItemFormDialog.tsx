"use client";

import { Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Item, ItemDetail, ItemKind, Location, Supplier } from "@/types/inventory";

import { GST_RATES, UNITS, decimalInput, errorMessage, numOrNull } from "./inventoryOptions";
import { Banner, LocationSelect } from "./shared";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: Item | null; // null = new
  locations: Location[];
  suppliers: Supplier[];
  categories: string[];
  onSaved: (item: ItemDetail) => void;
};

export function ItemFormDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        {props.open && <ItemForm {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function ItemForm({ item, locations, suppliers, categories, onSaved, onOpenChange }: Props) {
  const defaultLocation = locations.find((l) => l.isDefault && !l.archived) ?? locations.find((l) => !l.archived);
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? "stock");
  const [sku, setSku] = useState(item?.sku ?? "");
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState(item?.category ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "pcs");
  const [description, setDescription] = useState(item?.description ?? "");
  const [hsnCode, setHsnCode] = useState(item?.hsnCode ?? "");
  const [gstRate, setGstRate] = useState(String(item?.gstRate ?? 18));
  const [costPrice, setCostPrice] = useState(item ? String(item.costPrice) : "");
  const [sellingPrice, setSellingPrice] = useState(item?.sellingPrice != null ? String(item.sellingPrice) : "");
  const [reorderLevel, setReorderLevel] = useState(item?.reorderLevel != null ? String(item.reorderLevel) : "");
  const [reorderQty, setReorderQty] = useState(item?.reorderQty != null ? String(item.reorderQty) : "");
  const [trackBatches, setTrackBatches] = useState(item?.trackBatches ?? false);
  const [supplierId, setSupplierId] = useState(item?.preferredSupplier?.id ?? "");
  // Opening stock (new stock items only)
  const [openingQty, setOpeningQty] = useState("");
  const [openingLocation, setOpeningLocation] = useState(defaultLocation?.id ?? "");
  const [openingBatch, setOpeningBatch] = useState("");
  const [openingExpiry, setOpeningExpiry] = useState("");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const isNew = !item;
  const isStock = kind === "stock";
  const supplierOptions = [
    { value: "", label: "None" },
    ...suppliers.filter((s) => !s.archived || s.id === supplierId).map((s) => ({ value: s.id, label: s.name })),
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!sku.trim()) errs.sku = "SKU is required";
    if (!name.trim()) errs.name = "Name is required";
    const nums: [string, string][] = [
      ["costPrice", costPrice],
      ["sellingPrice", sellingPrice],
      ["reorderLevel", reorderLevel],
      ["reorderQty", reorderQty],
      ["openingStock.quantity", openingQty],
    ];
    for (const [k, v] of nums) if (v.trim() && !Number.isFinite(Number(v))) errs[k] = "Enter a number";
    if (hsnCode.trim() && !/^\d{4,8}$/.test(hsnCode.trim())) errs.hsnCode = "4 to 8 digits";
    const opening = isNew && isStock && Number(openingQty) > 0;
    if (opening && !openingLocation) errs["openingStock.locationId"] = "Choose a location";
    if (opening && trackBatches && !openingBatch.trim()) errs["openingStock.batchNo"] = "Enter the batch number";
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setPending(true);
    setErrors({});
    setFormError(null);
    const data = {
      kind,
      sku: sku.trim(),
      name: name.trim(),
      category: category.trim() || null,
      unit: unit.trim() || "pcs",
      description: description.trim() || null,
      hsnCode: hsnCode.trim() || null,
      gstRate: Number(gstRate),
      costPrice: Number(costPrice) || 0,
      sellingPrice: numOrNull(sellingPrice),
      reorderLevel: isStock ? numOrNull(reorderLevel) : null,
      reorderQty: isStock ? numOrNull(reorderQty) : null,
      trackBatches: isStock && trackBatches,
      preferredSupplierId: supplierId || null,
    };
    try {
      const saved = item
        ? await api.updateItem(item.id, data)
        : await api.createItem({
            ...data,
            openingStock: opening
              ? {
                  locationId: openingLocation,
                  quantity: Number(openingQty),
                  batchNo: trackBatches ? openingBatch.trim() : null,
                  expiryDate: trackBatches && openingExpiry ? openingExpiry : null,
                }
              : null,
          });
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
        <DialogTitle>{item ? `Edit ${item.name}` : "Add item"}</DialogTitle>
        <DialogDescription>
          Stock items are counted in quantities per location. Assets are individual units (laptops, phones) you give to people.
        </DialogDescription>
      </DialogHeader>

      <div role="radiogroup" aria-label="Kind of item" className="grid grid-cols-2 gap-2">
        {(
          [
            ["stock", "Stock item", "Counted: paper, ink, spare parts, goods you sell"],
            ["asset", "Asset", "Tracked one by one: laptops, phones, tools"],
          ] as const
        ).map(([value, label, hint]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              "rounded-xl border p-3 text-left transition-colors",
              kind === value ? "border-ink bg-surface" : "border-border hover:bg-surface/60",
            )}
          >
            <span className="block text-sm font-medium text-ink">{label}</span>
            <span className="block text-xs text-ink-muted">{hint}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="item-name" label="Name" error={errors.name} className="sm:col-span-2">
          <Input id="item-name" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} placeholder="e.g. A4 copier paper (500 sheets)" />
        </FormField>
        <FormField id="item-sku" label="SKU / item code" error={errors.sku} hint="Unique; letters, numbers, - _ . /">
          <Input id="item-sku" value={sku} maxLength={60} onChange={(e) => setSku(e.target.value.toUpperCase())} placeholder="PAP-A4" />
        </FormField>
        <FormField id="item-category" label="Category" error={errors.category}>
          <Input id="item-category" list="item-categories" value={category} maxLength={60} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Stationery" />
          <datalist id="item-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </FormField>
        <FormField id="item-unit" label="Unit" error={errors.unit}>
          <Input id="item-unit" list="item-units" value={unit} maxLength={20} onChange={(e) => setUnit(e.target.value)} disabled={!isStock} />
          <datalist id="item-units">
            {UNITS.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </FormField>
        <FormField id="item-supplier" label="Preferred supplier" hint="Used for reorder suggestions">
          <SelectField id="item-supplier" value={supplierId} onChange={setSupplierId} options={supplierOptions} />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <FormField id="item-cost" label="Purchase price (₹)" error={errors.costPrice} hint="Excl. GST">
          <Input id="item-cost" inputMode="decimal" value={costPrice} onChange={(e) => setCostPrice(decimalInput(e.target.value))} placeholder="0" />
        </FormField>
        <FormField id="item-price" label="Selling price (₹)" error={errors.sellingPrice} hint="Optional">
          <Input id="item-price" inputMode="decimal" value={sellingPrice} onChange={(e) => setSellingPrice(decimalInput(e.target.value))} />
        </FormField>
        <FormField id="item-hsn" label="HSN / SAC" error={errors.hsnCode}>
          <Input id="item-hsn" inputMode="numeric" value={hsnCode} maxLength={8} onChange={(e) => setHsnCode(e.target.value.replace(/\D/g, ""))} />
        </FormField>
        <FormField id="item-gst" label="GST rate">
          <SelectField
            id="item-gst"
            value={gstRate}
            onChange={setGstRate}
            options={[...new Set([...GST_RATES, Number(gstRate)])].sort((a, b) => a - b).map((r) => ({ value: String(r), label: `${r}%` }))}
          />
        </FormField>
      </div>

      {isStock && (
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="item-reorder" label="Reorder level" error={errors.reorderLevel} hint="Warn at or below this (all locations)">
            <Input id="item-reorder" inputMode="decimal" value={reorderLevel} onChange={(e) => setReorderLevel(decimalInput(e.target.value))} />
          </FormField>
          <FormField id="item-reorder-qty" label="Reorder quantity" error={errors.reorderQty} hint="Usual amount to order">
            <Input id="item-reorder-qty" inputMode="decimal" value={reorderQty} onChange={(e) => setReorderQty(decimalInput(e.target.value))} />
          </FormField>
          <label className="flex items-start gap-3 pt-5">
            <Switch checked={trackBatches} onCheckedChange={setTrackBatches} />
            <span>
              <span className="block text-sm text-ink">Batches & expiry</span>
              <span className="block text-xs text-ink-muted">Track batch / lot numbers with expiry dates</span>
            </span>
          </label>
        </div>
      )}

      <FormField id="item-desc" label="Description" hint="Optional; shown on purchase orders under the item">
        <Textarea id="item-desc" rows={2} value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} />
      </FormField>

      {isNew && isStock && (
        <div className="grid gap-3 rounded-xl border border-border p-3">
          <p className="text-sm font-medium text-ink">Opening stock (optional)</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="open-qty" label={`Quantity on hand (${unit || "pcs"})`} error={errors["openingStock.quantity"]}>
              <Input id="open-qty" inputMode="decimal" value={openingQty} onChange={(e) => setOpeningQty(decimalInput(e.target.value))} placeholder="0" />
            </FormField>
            <FormField id="open-loc" label="At location" error={errors["openingStock.locationId"]}>
              <LocationSelect id="open-loc" locations={locations} value={openingLocation} onChange={setOpeningLocation} />
            </FormField>
            {trackBatches && (
              <>
                <FormField id="open-batch" label="Batch number" error={errors["openingStock.batchNo"]}>
                  <Input id="open-batch" value={openingBatch} maxLength={60} onChange={(e) => setOpeningBatch(e.target.value)} />
                </FormField>
                <FormField id="open-exp" label="Expiry date" error={errors["openingStock.expiryDate"]}>
                  <Input id="open-exp" type="date" value={openingExpiry} onChange={(e) => setOpeningExpiry(e.target.value)} />
                </FormField>
              </>
            )}
          </div>
          {locations.length === 0 && <p className="text-xs text-ink-muted">Add a location first to record opening stock.</p>}
        </div>
      )}

      {formError && <Banner tone="error">{formError}</Banner>}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {item ? "Save changes" : "Add item"}
        </Button>
      </DialogFooter>
    </form>
  );
}
