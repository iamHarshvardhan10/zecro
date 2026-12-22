"use client";

import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { PageSettings, PaperSize } from "@/types/documents";

const SIZES: { value: PaperSize; label: string }[] = [
  { value: "A4", label: "A4 (210 × 297 mm)" },
  { value: "Letter", label: "US Letter (8.5 × 11 in)" },
  { value: "Legal", label: "US Legal (8.5 × 14 in)" },
];

const PRESETS: { label: string; margins: PageSettings["margins"] }[] = [
  { label: "Normal", margins: { top: 25, right: 25, bottom: 25, left: 25 } },
  { label: "Narrow", margins: { top: 13, right: 13, bottom: 13, left: 13 } },
  { label: "Moderate", margins: { top: 25, right: 19, bottom: 25, left: 19 } },
  { label: "Letterhead", margins: { top: 40, right: 20, bottom: 25, left: 20 } },
];

const SIDES = ["top", "bottom", "left", "right"] as const;

export function PageSetupDialog({
  open,
  onOpenChange,
  page,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  page: PageSettings;
  onSave: (page: PageSettings) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && <PageSetupForm page={page} onSave={onSave} onOpenChange={onOpenChange} />}
      </DialogContent>
    </Dialog>
  );
}

function PageSetupForm({
  page,
  onSave,
  onOpenChange,
}: {
  page: PageSettings;
  onSave: (page: PageSettings) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const [draft, setDraft] = useState<PageSettings>(page);
  const [margins, setMargins] = useState(() =>
    Object.fromEntries(SIDES.map((s) => [s, String(page.margins[s])])) as Record<(typeof SIDES)[number], string>,
  );

  const invalid = SIDES.some((s) => {
    const n = Number(margins[s]);
    return margins[s].trim() === "" || Number.isNaN(n) || n < 0 || n > 80;
  });

  const save = () => {
    if (invalid) return;
    onSave({ ...draft, margins: Object.fromEntries(SIDES.map((s) => [s, Number(margins[s])])) as PageSettings["margins"] });
    onOpenChange(false);
  };

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <DialogHeader>
        <DialogTitle>Page setup</DialogTitle>
        <DialogDescription>Paper and margins for the PDF and the Word file.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="page-size" label="Paper size">
          <SelectField
            id="page-size"
            value={draft.size}
            options={SIZES}
            onChange={(size) => setDraft((d) => ({ ...d, size }))}
          />
        </FormField>
        <FormField id="page-orientation" label="Orientation">
          <div id="page-orientation" className="grid grid-cols-2 gap-1 rounded-lg bg-surface p-1">
            {(["portrait", "landscape"] as const).map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, orientation: o }))}
                className={cn(
                  "h-7 rounded-md text-xs capitalize transition-colors",
                  draft.orientation === o ? "bg-white font-medium text-ink shadow-xs" : "text-ink-muted hover:text-ink",
                )}
              >
                {o}
              </button>
            ))}
          </div>
        </FormField>
      </div>

      <div className="grid gap-2">
        <p className="text-xs text-ink-muted">Margins (mm)</p>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <Button
              key={p.label}
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setMargins(Object.fromEntries(SIDES.map((s) => [s, String(p.margins[s])])) as typeof margins)
              }
            >
              {p.label}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SIDES.map((side) => (
            <FormField key={side} id={`margin-${side}`} label={side[0].toUpperCase() + side.slice(1)}>
              <Input
                id={`margin-${side}`}
                inputMode="decimal"
                value={margins[side]}
                onChange={(e) => setMargins((m) => ({ ...m, [side]: e.target.value }))}
              />
            </FormField>
          ))}
        </div>
        <p className="text-xs text-ink-subtle">
          The header and footer sit inside the top and bottom margins. Use a bigger top margin for a tall letterhead.
        </p>
        {invalid && <p className="text-xs text-red-600">Margins must be numbers from 0 to 80.</p>}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={invalid}>
          Apply
        </Button>
      </DialogFooter>
    </form>
  );
}
