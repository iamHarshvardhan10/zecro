"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError, api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Batch, Item, Location } from "@/types/inventory";

import { decimalInput, errorMessage, inr, qtyUnit } from "./inventoryOptions";
import { Banner, LocationSelect } from "./shared";

export type StockOp = "receive" | "issue" | "adjust" | "transfer";

const TITLES: Record<StockOp, { title: string; description: string; button: string }> = {
  receive: { title: "Receive stock", description: "Stock that arrived without a purchase order (a delivery, a customer return).", button: "Add to stock" },
  issue: { title: "Issue stock", description: "Stock used, sold, given out or written off.", button: "Take out of stock" },
  adjust: { title: "Stock count", description: "Enter what you counted; the difference is recorded as an adjustment.", button: "Save count" },
  transfer: { title: "Transfer stock", description: "Move stock from one location to another.", button: "Transfer" },
};

type Props = {
  op: StockOp | null;
  item: Item | null;
  locations: Location[];
  onOpenChange: (open: boolean) => void;
  onDone: (message: string) => void;
};

export function StockOpDialog(props: Props) {
  const open = !!props.op && !!props.item;
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        {open && <StockOpForm {...props} op={props.op!} item={props.item!} />}
      </DialogContent>
    </Dialog>
  );
}

const AUTO = "auto";
const NEW_BATCH = "new";

function StockOpForm({ op, item, locations, onOpenChange, onDone }: Props & { op: StockOp; item: Item }) {
  const active = locations.filter((l) => !l.archived);
  const holding = active.filter((l) => (item.byLocation[l.id] ?? 0) > 0);
  const firstWithStock = holding[0]?.id ?? "";
  const defaultLoc = (active.find((l) => l.isDefault) ?? active[0])?.id ?? "";

  const [locationId, setLocationId] = useState(op === "receive" || op === "adjust" ? defaultLoc : firstWithStock || defaultLoc);
  const [toLocationId, setToLocationId] = useState(active.find((l) => l.id !== (firstWithStock || defaultLoc))?.id ?? "");
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState(String(item.costPrice || ""));
  const [batchChoice, setBatchChoice] = useState(op === "receive" ? NEW_BATCH : op === "adjust" ? NEW_BATCH : AUTO);
  const [batchNo, setBatchNo] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Batch-tracked items: load the batches to pick from.
  useEffect(() => {
    if (!item.trackBatches) return;
    let cancelled = false;
    api.inventoryItem(item.id).then((d) => !cancelled && setBatches(d.batches), () => {});
    return () => {
      cancelled = true;
    };
  }, [item.id, item.trackBatches]);

  const here = batches.filter((b) => b.locationId === locationId);
  const atLocation = item.byLocation[locationId] ?? 0;
  const chosenBatch = here.find((b) => b.id === batchChoice);
  const current = item.trackBatches && op === "adjust" ? (chosenBatch?.quantity ?? 0) : atLocation;

  const batchOptions = [
    ...(op === "issue" || op === "transfer" ? [{ value: AUTO, label: "First to expire first (automatic)" }] : []),
    ...here.map((b) => ({
      value: b.id,
      label: `${b.batchNo} · ${qtyUnit(b.quantity, item.unit)}${b.expiryDate ? ` · exp ${formatDate(b.expiryDate)}` : ""}`,
    })),
    ...(op === "receive" || op === "adjust" ? [{ value: NEW_BATCH, label: op === "receive" ? "New / other batch number" : "A batch not listed" }] : []),
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(quantity);
    const errs: Record<string, string> = {};
    if (!locationId) errs.locationId = "Choose a location";
    if (op === "transfer" && !toLocationId) errs.toLocationId = "Choose where it goes";
    if (quantity.trim() === "" || !Number.isFinite(n) || (op === "adjust" ? n < 0 : n <= 0)) errs.quantity = op === "adjust" ? "Enter the counted quantity" : "Enter a quantity above 0";
    if (item.trackBatches && batchChoice === NEW_BATCH && !batchNo.trim()) errs.batchNo = "Enter the batch number";
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setPending(true);
    setErrors({});
    setFormError(null);
    const common = { itemId: item.id, reference: reference.trim() || null, note: note.trim() || null };
    const batchId = item.trackBatches && batchChoice !== AUTO && batchChoice !== NEW_BATCH ? batchChoice : null;
    const newBatch = item.trackBatches && batchChoice === NEW_BATCH;
    try {
      if (op === "receive") {
        await api.receiveStock({
          ...common,
          locationId,
          quantity: n,
          unitCost: unitCost.trim() ? Number(unitCost) : null,
          batchNo: item.trackBatches ? (newBatch ? batchNo.trim() : chosenBatch?.batchNo ?? null) : null,
          expiryDate: newBatch && expiryDate ? expiryDate : null,
        });
        onDone(`Added ${qtyUnit(n, item.unit)} of ${item.name}`);
      } else if (op === "issue") {
        await api.issueStock({ ...common, locationId, quantity: n, batchId });
        onDone(`Took ${qtyUnit(n, item.unit)} of ${item.name} out of stock`);
      } else if (op === "adjust") {
        const r = await api.adjustStock({
          ...common,
          locationId,
          countedQuantity: n,
          batchId,
          batchNo: newBatch ? batchNo.trim() : null,
          expiryDate: newBatch && expiryDate ? expiryDate : null,
        });
        onDone(r.unchanged ? "The count matches the stock; nothing changed" : `Stock count saved for ${item.name}`);
      } else {
        await api.transferStock({ ...common, fromLocationId: locationId, toLocationId, quantity: n, batchId });
        onDone(`Moved ${qtyUnit(n, item.unit)} of ${item.name}`);
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(errorMessage(err));
      setPending(false);
    }
  };

  const t = TITLES[op];
  const after =
    quantity.trim() && Number.isFinite(Number(quantity))
      ? op === "receive"
        ? atLocation + Number(quantity)
        : op === "adjust"
          ? Number(quantity)
          : atLocation - Number(quantity)
      : null;

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>
          {t.title} · {item.name}
        </DialogTitle>
        <DialogDescription>{t.description}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="op-loc" label={op === "transfer" ? "From" : "Location"} error={errors.locationId}>
          <LocationSelect
            id="op-loc"
            locations={op === "issue" || op === "transfer" ? locations.filter((l) => (item.byLocation[l.id] ?? 0) > 0) : locations}
            value={locationId}
            onChange={(id) => {
              setLocationId(id);
              if (op !== "receive" && op !== "adjust") setBatchChoice(AUTO);
            }}
          />
        </FormField>
        {op === "transfer" ? (
          <FormField id="op-to" label="To" error={errors.toLocationId}>
            <LocationSelect id="op-to" locations={locations.filter((l) => l.id !== locationId)} value={toLocationId} onChange={setToLocationId} />
          </FormField>
        ) : (
          <div className="grid content-end pb-2 text-xs text-ink-muted">
            On hand here: <span className="text-sm text-ink">{qtyUnit(atLocation, item.unit)}</span>
          </div>
        )}

        {item.trackBatches && (
          <FormField id="op-batch" label="Batch" className="sm:col-span-2">
            <SelectField id="op-batch" value={batchChoice} onChange={setBatchChoice} options={batchOptions} />
          </FormField>
        )}
        {item.trackBatches && batchChoice === NEW_BATCH && (
          <>
            <FormField id="op-batchno" label="Batch number" error={errors.batchNo}>
              <Input id="op-batchno" value={batchNo} maxLength={60} onChange={(e) => setBatchNo(e.target.value)} />
            </FormField>
            <FormField id="op-exp" label="Expiry date" error={errors.expiryDate}>
              <Input id="op-exp" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </FormField>
          </>
        )}

        <FormField
          id="op-qty"
          label={op === "adjust" ? `Counted quantity (${item.unit})` : `Quantity (${item.unit})`}
          error={errors.quantity}
          hint={op === "adjust" ? `Recorded now: ${qtyUnit(current, item.unit)}` : undefined}
        >
          <Input id="op-qty" inputMode="decimal" autoFocus value={quantity} onChange={(e) => setQuantity(decimalInput(e.target.value))} />
        </FormField>
        {op === "receive" ? (
          <FormField id="op-cost" label="Cost per unit (₹, excl. GST)" error={errors.unitCost} hint={`Average now ${inr(item.avgCost)}`}>
            <Input id="op-cost" inputMode="decimal" value={unitCost} onChange={(e) => setUnitCost(decimalInput(e.target.value))} />
          </FormField>
        ) : (
          <div className="grid content-end pb-2 text-xs text-ink-muted">
            {after != null && op !== "transfer" && (
              <>
                After: <span className={after < 0 ? "text-sm text-red-600" : "text-sm text-ink"}>{qtyUnit(after, item.unit)}</span>
              </>
            )}
          </div>
        )}

        <FormField id="op-ref" label="Reference" hint={op === "issue" ? "e.g. project, invoice or person" : "e.g. delivery challan no."}>
          <Input id="op-ref" value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} />
        </FormField>
        <FormField id="op-note" label="Note">
          <Input id="op-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={op === "adjust" ? "e.g. monthly count, 2 damaged" : ""} />
        </FormField>
      </div>

      {formError && <Banner tone="error">{formError}</Banner>}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {t.button}
        </Button>
      </DialogFooter>
    </form>
  );
}
