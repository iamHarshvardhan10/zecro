"use client";

import { Download, Receipt } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import { formatTimestamp } from "@/lib/format";

import { Banner } from "./PayrollRunView";
import { days, errorMessage, inr } from "./payrollOptions";

const load = () => api.myPayslips();

/** The signed-in member's own salary slips (only those HR has sent). */
export function MyPayslips() {
  const { data, error } = useApiData(load);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-48 rounded-2xl" />;
  if (!data.length) {
    return (
      <div className="rounded-2xl border border-border bg-white">
        <EmptyState icon={Receipt} title="No salary slips yet" description="Your salary slips appear here once HR sends them." />
      </div>
    );
  }

  const download = (id: string, format: "pdf" | "docx") =>
    api.downloadPayslip(id, format).catch((err) => setDownloadError(errorMessage(err)));

  return (
    <div className="grid gap-3">
      {downloadError && <Banner tone="error">{downloadError}</Banner>}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data.map((p) => (
          <li key={p.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
            <div>
              <p className="text-sm text-ink-muted">{p.label}</p>
              <p className="text-2xl tabular-nums text-ink">{inr(p.netPay)}</p>
              <p className="text-xs text-ink-subtle">
                Gross {inr(p.grossEarnings)} · deductions {inr(p.totalDeductions)}
                {p.lopDays ? ` · ${days(p.lopDays)} loss of pay` : ""}
              </p>
            </div>
            <p className="text-xs text-ink-subtle">Sent {formatTimestamp(p.sentAt)}</p>
            <div className="mt-auto flex gap-2">
              <Button size="sm" variant="outline" onClick={() => void download(p.id, "pdf")}>
                <Download /> PDF
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void download(p.id, "docx")}>
                <Download /> Word
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
