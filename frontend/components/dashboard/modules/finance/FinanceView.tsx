"use client";

import { Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";

import { BillsTab } from "./BillsTab";
import { BudgetsTab } from "./BudgetsTab";
import { ExpensesTab } from "./ExpensesTab";
import { periodPresets } from "./financeFormat";
import { LedgerTab } from "./LedgerTab";
import { OverviewTab } from "./OverviewTab";
import { ReportsTab } from "./ReportsTab";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "ledger", label: "Clients & projects" },
  { value: "expenses", label: "Expenses & claims" },
  { value: "bills", label: "Vendor bills" },
  { value: "reports", label: "P&L, cash & GST" },
  { value: "budgets", label: "Budgets" },
];

export function FinanceView() {
  const router = useRouter();
  const params = useSearchParams();
  const { data: options, error } = useApiData(api.financeOptions);
  const presets = periodPresets();
  const [periodKey, setPeriodKey] = useState("fy");
  const period = presets.find((p) => p.key === periodKey) ?? presets[3];
  const tab = TABS.some((t) => t.value === params.get("tab")) ? params.get("tab")! : "overview";
  const setTab = (t: string) => router.replace(`/dashboard/finance?tab=${t}`, { scroll: false });

  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>;
  if (!options) return <Loader2 className="mx-auto mt-16 size-6 animate-spin text-ink-muted" />;

  // Without finance access: only your own expense claims.
  if (!options.canView) {
    return (
      <>
        <PageHeader title="My expense claims" description="Paid for something for work? Claim it back here with the receipt. Finance approves and reimburses it." />
        <ExpensesTab options={options} mine />
      </>
    );
  }

  const periodTabs = tab === "overview" || tab === "ledger";
  return (
    <>
      <PageHeader
        title="Finance"
        description="What each client and project brought in, what it cost, and what's left: invoices, payments, expenses, vendor bills and salaries together."
        actions={
          periodTabs ? (
            <SelectField aria-label="Period" className="h-9 w-44" value={periodKey} onChange={setPeriodKey} options={presets.map((p) => ({ value: p.key, label: p.label }))} />
          ) : undefined
        }
      />
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="gap-6">
        <TabsList className="h-auto! flex-wrap">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="flex-none px-3">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          <OverviewTab period={period} options={options} onTab={setTab} />
        </TabsContent>
        <TabsContent value="ledger">
          <LedgerTab period={period} />
        </TabsContent>
        <TabsContent value="expenses">
          <ExpensesTab options={options} />
        </TabsContent>
        <TabsContent value="bills">
          <BillsTab options={options} />
        </TabsContent>
        <TabsContent value="reports">
          <ReportsTab />
        </TabsContent>
        <TabsContent value="budgets">
          <BudgetsTab canManage={options.canManage} />
        </TabsContent>
      </Tabs>
    </>
  );
}
