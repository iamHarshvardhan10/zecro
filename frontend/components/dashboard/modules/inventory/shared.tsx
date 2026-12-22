"use client";

import { SelectField } from "@/components/dashboard/common/SelectField";
import { cn } from "@/lib/utils";
import type { Location } from "@/types/inventory";

export function Banner({ tone, children, className }: { tone: "error" | "success" | "warning" | "info"; children: React.ReactNode; className?: string }) {
  const tones = {
    error: "bg-red-50 text-red-700",
    success: "bg-brand-lime-soft text-[#55700a]",
    warning: "bg-amber-50 text-amber-800",
    info: "bg-brand-blue-soft text-[#2f5f9e]",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex flex-wrap items-center gap-2 rounded-xl px-4 py-2.5 text-sm", tones[tone], className)}>
      {children}
    </div>
  );
}

/** Location picker; archived locations are left out unless `includeArchived`. */
export function LocationSelect({
  id,
  locations,
  value,
  onChange,
  includeArchived,
  allowNone,
  noneLabel = "None",
  disabled,
}: {
  id?: string;
  locations: Location[];
  value: string;
  onChange: (id: string) => void;
  includeArchived?: boolean;
  allowNone?: boolean;
  noneLabel?: string;
  disabled?: boolean;
}) {
  const options = [
    ...(allowNone ? [{ value: "", label: noneLabel }] : []),
    ...locations
      .filter((l) => includeArchived || !l.archived || l.id === value)
      .map((l) => ({ value: l.id, label: `${l.name}${l.archived ? " (archived)" : ""}` })),
  ];
  return <SelectField id={id} value={value} onChange={onChange} options={options} disabled={disabled} placeholder="Choose a location" />;
}

/** A label/value grid for detail panels. */
export function DetailGrid({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl bg-surface p-3 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-muted">{label}</dt>
          <dd className="min-w-0 break-words text-ink">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
