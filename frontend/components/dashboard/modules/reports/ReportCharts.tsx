"use client";

import { DonutChart } from "@/components/dashboard/charts/DonutChart";
import { SimpleBarChart } from "@/components/dashboard/charts/SimpleBarChart";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import type { ChartConfig } from "@/components/ui/chart";
import { INVOICE_STATUS } from "@/constants/dashboard/status";
import { formatCompactCurrency } from "@/lib/format";
import { useAppSelector } from "@/redux/hooks";
import { selectClients } from "@/redux/slices/crmSlice";
import { selectInvoices } from "@/redux/slices/financeSlice";
import type { InvoiceStatus } from "@/types/dashboard";

const industryConfig = { value: { label: "Lifetime value", color: "var(--chart-2)" } } satisfies ChartConfig;

export function ReportCharts() {
  const invoices = useAppSelector(selectInvoices);
  const clients = useAppSelector(selectClients);

  const invoiceSlices = (Object.keys(INVOICE_STATUS) as InvoiceStatus[]).map((status) => ({
    key: status,
    label: INVOICE_STATUS[status].label,
    value: invoices.filter((i) => i.status === status).reduce((sum, i) => sum + i.amount, 0),
  }));
  const invoiced = invoiceSlices.reduce((sum, s) => sum + s.value, 0);

  const byIndustry = Object.entries(
    clients.reduce<Record<string, number>>((acc, c) => {
      acc[c.industry || "Other"] = (acc[c.industry || "Other"] ?? 0) + c.lifetimeValue;
      return acc;
    }, {}),
  )
    .map(([industry, value]) => ({ industry, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <SectionCard title="Revenue by industry" description="Client lifetime value, top 6" className="xl:col-span-2">
        <SimpleBarChart data={byIndustry} categoryKey="industry" config={industryConfig} className="h-72" />
      </SectionCard>
      <SectionCard title="Invoices by status" description="Share of total invoiced">
        <DonutChart data={invoiceSlices} centerLabel="Invoiced" centerValue={formatCompactCurrency(invoiced)} />
      </SectionCard>
    </div>
  );
}
