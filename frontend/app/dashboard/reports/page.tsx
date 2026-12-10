import type { Metadata } from "next";

import { RevenueAreaChart } from "@/components/dashboard/charts/RevenueAreaChart";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { ReportCharts } from "@/components/dashboard/modules/reports/ReportCharts";
import { ReportLibrary } from "@/components/dashboard/modules/reports/ReportLibrary";
import { CASH_FLOW } from "@/data/mock/finance";
import { REPORTS } from "@/data/mock/operations";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <>
      <PageHeader
        title="Reports"
        description="Business analytics across sales, finance, operations and people."
      />

      <SectionCard title="Revenue trend" description="Trailing 12 months">
        <RevenueAreaChart data={CASH_FLOW} />
      </SectionCard>

      <ReportCharts />
      <ReportLibrary reports={REPORTS} />
    </>
  );
}
