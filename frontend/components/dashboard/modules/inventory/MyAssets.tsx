"use client";

import { Laptop } from "lucide-react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import { formatDate, formatTimestamp } from "@/lib/format";

import { CONDITION_LABEL } from "./inventoryOptions";
import { Banner } from "./shared";

export function MyAssets() {
  const { data, error } = useApiData(api.myAssets);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-48 rounded-2xl" />;
  if (data.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-white">
        <EmptyState icon={Laptop} title="Nothing assigned to you" description="Company equipment given to you (laptop, phone, ID card…) shows up here." />
      </div>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {data.map((a) => (
        <div key={a.id} className="grid gap-2 rounded-2xl border border-border bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-medium">{a.item.name}</p>
              <p className="text-xs text-ink-subtle">
                {a.assetTag}
                {a.serialNumber ? ` · S/N ${a.serialNumber}` : ""}
              </p>
            </div>
            {a.overdue ? <StatusPill tone="danger" label="Overdue" /> : <StatusPill tone="info" label="With you" />}
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            <dt className="text-ink-muted">Since</dt>
            <dd>{a.assignedAt ? formatTimestamp(a.assignedAt) : "—"}</dd>
            <dt className="text-ink-muted">Condition</dt>
            <dd>{CONDITION_LABEL[a.condition]}</dd>
            {a.dueBackAt && (
              <>
                <dt className="text-ink-muted">Return by</dt>
                <dd className={a.overdue ? "text-red-600" : ""}>{formatDate(a.dueBackAt)}</dd>
              </>
            )}
            {a.warrantyUntil && (
              <>
                <dt className="text-ink-muted">Warranty</dt>
                <dd>{formatDate(a.warrantyUntil)}</dd>
              </>
            )}
          </dl>
        </div>
      ))}
    </div>
  );
}
