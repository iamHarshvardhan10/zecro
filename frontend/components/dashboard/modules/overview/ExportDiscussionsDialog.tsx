"use client";

import { Download, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDisclosure } from "@/hooks/useDisclosure";
import { usePermission } from "@/hooks/useSession";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { DiscussionExportLayout } from "@/types/discussions";

const LAYOUTS: { value: DiscussionExportLayout; title: string; description: string }[] = [
  { value: "single", title: "All days in one sheet", description: "One row per point, with its date. Easy to filter and sort." },
  { value: "daily", title: "One sheet per day", description: "A separate tab for each meeting day." },
];

/** Local "YYYY-MM-DD", optionally on the 1st of the month. */
function localIso(firstOfMonth = false) {
  const d = new Date();
  const day = firstOfMonth ? 1 : d.getDate();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function ExportDiscussionsDialog() {
  const canView = usePermission("discussions.view");
  const { isOpen, setIsOpen, close } = useDisclosure();
  const [from, setFrom] = useState(() => localIso(true));
  const [to, setTo] = useState(() => localIso());
  const [layout, setLayout] = useState<DiscussionExportLayout>("single");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (!canView) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      await api.downloadDiscussions(from, to, layout);
      close();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setFieldErrors(err.fieldErrors);
      else setError(err instanceof Error ? err.message : "Download failed");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={<Button variant="outline" className="rounded-full" />}>
        <Download /> Export to Excel
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Export discussion points</DialogTitle>
            <DialogDescription>Download the points for a date range as an Excel file (.xlsx).</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="export-from" label="From" error={fieldErrors.from}>
              <Input id="export-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            </FormField>
            <FormField id="export-to" label="To" error={fieldErrors.to}>
              <Input id="export-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </FormField>
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-xs text-ink-muted">Layout</legend>
            {LAYOUTS.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-xl border border-border px-3 py-2.5",
                  layout === option.value && "border-primary bg-brand-purple-soft/40",
                )}
              >
                <input
                  type="radio"
                  name="export-layout"
                  value={option.value}
                  checked={layout === option.value}
                  onChange={() => setLayout(option.value)}
                  className="mt-1 accent-primary"
                />
                <span>
                  <span className="block text-sm text-ink">{option.title}</span>
                  <span className="block text-xs text-ink-subtle">{option.description}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !from || !to}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Download />} Download
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
