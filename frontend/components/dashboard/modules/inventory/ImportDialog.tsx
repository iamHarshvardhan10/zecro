"use client";

import { Download, FileUp, Loader2 } from "lucide-react";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, api } from "@/lib/api";
import type { ImportResult, ImportRow, Location } from "@/types/inventory";

import { IMPORT_TEMPLATE, errorMessage, parseCsv } from "./inventoryOptions";
import { Banner, LocationSelect } from "./shared";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; locations: Location[]; onImported: (message: string) => void };

export function ImportDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">{props.open && <ImportForm {...props} />}</DialogContent>
    </Dialog>
  );
}

// CSV header → field. Several spellings are accepted so exports from other tools work.
const HEADERS: Record<string, keyof ImportRow> = {
  sku: "sku",
  item_code: "sku",
  code: "sku",
  name: "name",
  item_name: "name",
  kind: "kind",
  type: "kind",
  category: "category",
  unit: "unit",
  uom: "unit",
  hsn: "hsnCode",
  hsn_code: "hsnCode",
  hsn_sac: "hsnCode",
  gst: "gstRate",
  gst_rate: "gstRate",
  cost: "costPrice",
  cost_price: "costPrice",
  purchase_price: "costPrice",
  price: "sellingPrice",
  selling_price: "sellingPrice",
  reorder_level: "reorderLevel",
  reorder_qty: "reorderQty",
  track_batches: "trackBatches",
  preferred_supplier: "preferredSupplier",
  supplier: "preferredSupplier",
  description: "description",
  opening_stock: "openingStock",
  quantity: "openingStock",
  qty: "openingStock",
  batch_no: "batchNo",
  batch: "batchNo",
  expiry_date: "expiryDate",
  expiry: "expiryDate",
}
const NUMERIC = new Set<keyof ImportRow>(["gstRate", "costPrice", "sellingPrice", "reorderLevel", "reorderQty", "openingStock"]);

/** Turns parsed CSV into import rows; returns problems that stop the file before it reaches the server. */
function toRows(cells: string[][]): { rows: ImportRow[]; problem: string | null } {
  if (cells.length < 2) return { rows: [], problem: "The file needs a header row and at least one item." };
  const head = cells[0].map((h) => HEADERS[h.trim().toLowerCase().replace(/[\s-]+/g, "_")]);
  if (!head.includes("sku") || !head.includes("name")) return { rows: [], problem: "The header row must have “sku” and “name” columns." };
  const rows = cells.slice(1).map((r) => {
    const row: Record<string, unknown> = {};
    head.forEach((field, i) => {
      if (!field) return;
      const raw = (r[i] ?? "").trim();
      if (raw === "") return;
      if (NUMERIC.has(field)) row[field] = Number(raw.replace(/[₹,%\s]/g, ""));
      else if (field === "kind") row[field] = raw.toLowerCase().startsWith("asset") ? "asset" : "stock";
      else if (field === "trackBatches") row[field] = raw;
      else row[field] = raw;
    });
    return row as ImportRow;
  });
  return { rows, problem: null };
}

/** "rows.3.sku" field errors → "Line 5 (sku): …", since row 0 is line 2 of the file. */
function lineErrors(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null;
  const lines = Object.entries(err.fieldErrors)
    .map(([field, message]) => {
      const m = /^rows\.(\d+)\.(\w+)/.exec(field);
      return m ? `Line ${Number(m[1]) + 2} (${m[2]}): ${message}` : null;
    })
    .filter(Boolean);
  return lines.length ? `Fix these in the file and choose it again. ${lines.slice(0, 5).join(" · ")}${lines.length > 5 ? ` · and ${lines.length - 5} more` : ""}` : null;
}

function ImportForm({ locations, onOpenChange, onImported }: Props) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [locationId, setLocationId] = useState((locations.find((l) => l.isDefault && !l.archived) ?? locations.find((l) => !l.archived))?.id ?? "");
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const check = async (next: ImportRow[], loc: string) => {
    setPending(true);
    setError(null);
    try {
      setPreview(await api.importItems(next, loc || null, true));
    } catch (err) {
      setPreview(null);
      setError(lineErrors(err) ?? errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setPreview(null);
    const { rows: parsed, problem } = toRows(parseCsv(await file.text()));
    if (problem) {
      setRows([]);
      setError(problem);
      return;
    }
    setRows(parsed);
    await check(parsed, locationId);
  };

  const save = async () => {
    setPending(true);
    setError(null);
    try {
      const result = await api.importItems(rows, locationId || null, false);
      if (!result.saved) {
        setPreview(result);
        setError("Some rows have problems; fix them in the file and choose it again.");
        return;
      }
      onImported(`Imported: ${result.summary.create} new item${result.summary.create === 1 ? "" : "s"}, ${result.summary.update} updated`);
      onOpenChange(false);
    } catch (err) {
      setError(lineErrors(err) ?? errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(IMPORT_TEMPLATE)}`;
  const withErrors = preview?.rows.filter((r) => r.errors.length) ?? [];

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Import items from CSV</DialogTitle>
        <DialogDescription>
          Items are matched by SKU: existing ones are updated, new ones are added. Opening stock is only added for new stock items.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" render={<a href={templateHref} download="inventory-import-template.csv" />}>
          <Download /> Download template
        </Button>
        <span className="text-xs text-ink-subtle">Save from Excel or Google Sheets as “CSV (comma delimited)”.</span>
      </div>

      <label className="grid cursor-pointer place-items-center gap-2 rounded-xl border border-dashed border-border p-6 text-center hover:bg-surface/60">
        <FileUp className="size-6 text-ink-muted" aria-hidden />
        <span className="text-sm text-ink">{fileName ?? "Choose a .csv file"}</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
      </label>

      <FormField id="import-loc" label="Opening stock goes to" hint="For rows with an opening_stock quantity">
        <LocationSelect
          id="import-loc"
          locations={locations}
          value={locationId}
          onChange={(id) => {
            setLocationId(id);
            if (rows.length) void check(rows, id);
          }}
        />
      </FormField>

      {pending && !preview && (
        <p className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="size-4 animate-spin" /> Checking the file…
        </p>
      )}

      {preview && (
        <div className="grid gap-2">
          <Banner tone={preview.summary.errors ? "warning" : "info"}>
            {preview.summary.create} new · {preview.summary.update} to update
            {preview.summary.errors ? ` · ${preview.summary.errors} with problems` : " · no problems found"}
          </Banner>
          {withErrors.length > 0 && (
            <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-xl border border-border text-sm">
              {withErrors.map((r) => (
                <li key={r.line} className="px-3 py-2">
                  <span className="font-medium">
                    Line {r.line}: {r.sku || "(no SKU)"}
                  </span>{" "}
                  <span className="text-red-600">{r.errors.join("; ")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && <Banner tone="error">{error}</Banner>}

      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={() => void save()} disabled={pending || !preview || preview.summary.errors > 0 || !rows.length}>
          {pending && preview && <Loader2 className="animate-spin" />}
          Import {rows.length ? `${rows.length} row${rows.length === 1 ? "" : "s"}` : ""}
        </Button>
      </DialogFooter>
    </div>
  );
}
