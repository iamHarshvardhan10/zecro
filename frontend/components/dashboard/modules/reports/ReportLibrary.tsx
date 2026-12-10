"use client";

import { Download, FileSpreadsheet } from "lucide-react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { downloadCsv } from "@/lib/csv";
import { useAppSelector } from "@/redux/hooks";
import { selectClients } from "@/redux/slices/crmSlice";
import { selectExpenses, selectInvoices } from "@/redux/slices/financeSlice";
import { selectEmployees } from "@/redux/slices/hrSlice";
import { selectProducts } from "@/redux/slices/inventorySlice";
import type { StatusTone } from "@/types";
import type { ReportDefinition } from "@/types/dashboard";

const CATEGORY_TONE: Record<ReportDefinition["category"], StatusTone> = {
  Sales: "info",
  Finance: "success",
  Operations: "blue",
  People: "warning",
};

export function ReportLibrary({ reports }: { reports: ReportDefinition[] }) {
  // Exports use live store data, so edits made elsewhere in the app are included.
  const datasets = {
    invoices: useAppSelector(selectInvoices),
    expenses: useAppSelector(selectExpenses),
    clients: useAppSelector(selectClients),
    employees: useAppSelector(selectEmployees),
    products: useAppSelector(selectProducts),
  };

  return (
    <SectionCard title="Report library" description="Export any dataset as CSV">
      <ul className="divide-y divide-border">
        {reports.map((report) => (
          <li key={report.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-ink-muted">
              <FileSpreadsheet className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
                {report.name}
                <StatusPill label={report.category} tone={CATEGORY_TONE[report.category]} />
              </p>
              <p className="truncate text-xs text-ink-muted">{report.description}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadCsv(report.name.toLowerCase().replace(/\s+/g, "-"), datasets[report.dataset])
              }
            >
              <Download /> CSV
            </Button>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
