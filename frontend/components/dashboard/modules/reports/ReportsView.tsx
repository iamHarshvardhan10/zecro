"use client";

import { Download, Loader2, Lock } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { fmtDate } from "@/components/dashboard/modules/finance/financeFormat";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiData } from "@/hooks/useApiData";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type {
  InventoryReport as InventoryData,
  InvoicesReport as InvoicesData,
  PeopleReport as PeopleData,
  ProfitReport as ProfitData,
  ReportMonths,
  ReportOptions,
  ReportResult,
  ReportSection,
  SalesReport as SalesData,
  WorkReport as WorkData,
} from "@/types/reports";

import { InventoryReport } from "./InventoryReport";
import { InvoicesReport } from "./InvoicesReport";
import { PeopleReport } from "./PeopleReport";
import { ProfitReport } from "./ProfitReport";
import { SalesReport } from "./SalesReport";
import { WorkReport } from "./WorkReport";
import { monthChoices, monthsFrom, reportPresets } from "./reportPeriods";

const TAB_LABEL: Record<ReportSection, string> = {
  sales: "Sales",
  invoices: "Invoices & payments",
  profit: "Profit & costs",
  work: "Projects & tasks",
  people: "People",
  inventory: "Inventory",
};
const spinner = <Loader2 className="mx-auto mt-12 size-6 animate-spin text-ink-muted" aria-label="Loading" />;
const failed = (message: string) => <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{message}</p>;

function Section({ section, result }: { section: ReportSection; result: ReportResult }) {
  const { report, period } = result;
  const compared = period.previous ? `vs ${fmtDate(period.previous.from)} – ${fmtDate(period.previous.to)}` : "";
  switch (section) {
    case "sales":
      return <SalesReport data={report as SalesData} compared={compared} />;
    case "invoices":
      return <InvoicesReport data={report as InvoicesData} compared={compared} />;
    case "profit":
      return <ProfitReport data={report as ProfitData} compared={compared} />;
    case "work":
      return <WorkReport data={report as WorkData} compared={compared} />;
    case "people":
      return <PeopleReport data={report as PeopleData} />;
    case "inventory":
      return <InventoryReport data={report as InventoryData} />;
  }
}

/** Mounted afresh (by key) for each section and period. */
function LoadedSection({ section, months }: { section: ReportSection; months: ReportMonths }) {
  const { data, error } = useApiData(() => api.report(section, months));
  if (error) return failed(error);
  return data ? <Section section={section} result={data} /> : spinner;
}

function Reports({ options }: { options: ReportOptions }) {
  const router = useRouter();
  const params = useSearchParams();
  const presets = reportPresets();
  const fy = presets.find((p) => p.key === "fy")!;
  const months = monthsFrom(params) ?? { from: fy.from, to: fy.to };
  const preset = presets.find((p) => p.from === months.from && p.to === months.to);
  const [custom, setCustom] = useState(!preset);
  const tab = options.sections.find((s) => s === params.get("tab")) ?? options.sections[0];

  // The tab and period live in the address, so a report can be bookmarked or shared.
  const go = (next: { tab?: ReportSection } & Partial<ReportMonths>) => {
    const to = { tab, ...months, ...next };
    router.replace(`/dashboard/reports?${new URLSearchParams(to)}`, { scroll: false });
  };
  const choices = monthChoices();
  const downloads = options.downloads.filter((d) => d.section === tab);

  return (
    <>
      <PageHeader
        title="Reports"
        description="How the business did over a period, from your real records."
        actions={
          <>
            <SelectField
              aria-label="Period"
              className="h-9 w-44"
              value={custom || !preset ? "custom" : preset.key}
              onChange={(key) => {
                const chosen = presets.find((p) => p.key === key);
                setCustom(!chosen);
                if (chosen) go({ from: chosen.from, to: chosen.to });
              }}
              options={[...presets.map((p) => ({ value: p.key, label: p.label })), { value: "custom", label: "Choose months" }]}
            />
            {(custom || !preset) && (
              <>
                {/* Moving one end past the other brings the other along. */}
                <SelectField aria-label="From month" className="h-9 w-44" value={months.from} onChange={(from) => go({ from, to: from > months.to ? from : months.to })} options={choices} />
                <span className="text-sm text-ink-muted">to</span>
                <SelectField aria-label="To month" className="h-9 w-44" value={months.to} onChange={(to) => go({ to, from: to < months.from ? to : months.from })} options={choices} />
              </>
            )}
          </>
        }
      />
      <Tabs value={tab} onValueChange={(v) => go({ tab: v as ReportSection })} className="gap-6">
        <TabsList className="h-auto! flex-wrap">
          {options.sections.map((s) => (
            <TabsTrigger key={s} value={s} className="h-7 flex-none px-3">
              {TAB_LABEL[s]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={tab} className="grid gap-6 [&>*]:min-w-0">
          <LoadedSection key={`${tab} ${months.from} ${months.to}`} section={tab} months={months} />
          {downloads.length > 0 && (
            <SectionCard title="Download" description="CSV files for Excel or Google Sheets, for the period above">
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {downloads.map((d) => (
                  <li key={d.key}>
                    <a href={api.reportDownloadUrl(d.key, months)} download className="flex h-full items-start gap-3 rounded-xl border border-border p-3 hover:bg-surface/50">
                      <Download className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm text-ink">{d.label}</span>
                        <span className="block text-xs text-ink-subtle">
                          {d.description}
                          {d.now && " (as of today)"}
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

function LoadedReports() {
  const { data: options, error } = useApiData(api.reportOptions);
  if (error) return failed(error);
  if (!options) return spinner;
  if (!options.sections.length) {
    return <EmptyState icon={Lock} title="No reports for your role yet" description="Your role can open Reports but none of the modules they cover. Ask an admin to add one." />;
  }
  return <Reports options={options} />;
}

export function ReportsView() {
  const allowed = usePermission("reports.view");
  if (!allowed) return <EmptyState icon={Lock} title="Reports aren't part of your role" description="Ask an admin for the “View & export reports” permission." />;
  return <LoadedReports />;
}
