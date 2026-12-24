import { ArrowDownLeft, ArrowUpRight, Banknote, Landmark } from "lucide-react";
import Link from "next/link";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { ProfitText, fmtMonth } from "@/components/dashboard/modules/finance/financeFormat";
import type { ProfitReport as Data } from "@/types/reports";

import { MonthChart, Pair, RankedBars, ReportTable, StatRow, inr, percent, trend } from "./reportParts";

export function ProfitReport({ data, compared }: { data: Data; compared: string }) {
  const { totals: t, change } = data;
  return (
    <div className="grid gap-6">
      <StatRow>
        <StatCard label="Revenue" value={inr(t.revenue)} icon={ArrowUpRight} accent="lime" change={trend(change.revenue)} hint={change.revenue == null ? "Before GST" : compared} />
        <StatCard label="Costs" value={inr(t.costs)} icon={ArrowDownLeft} accent="purple" change={trend(change.costs)} invertTrend hint={change.costs == null ? "Before GST" : compared} />
        <StatCard label="Profit" value={inr(t.profit)} icon={Landmark} accent="blue" change={trend(change.profit)} hint={change.profit == null ? `${percent(t.margin)} margin` : compared} />
        <StatCard label="Net cash" value={inr(t.netCash)} icon={Banknote} accent="lime" hint="Money in less money out" />
      </StatRow>
      <Pair>
        <SectionCard title="Revenue and costs" description="Before GST">
          <MonthChart rows={data.months} series={[{ key: "revenue", label: "Revenue" }, { key: "costs", label: "Costs" }]} money empty="No revenue or costs in this period." />
        </SectionCard>
        <SectionCard title="Where the money went" description="Salaries, expenses and vendor bills, before GST">
          <RankedBars rows={data.categories.slice(0, 8).map((c) => ({ key: c.key, label: c.label, value: c.amount, note: percent(c.share) }))} format={inr} empty="No costs in this period." />
          {data.categories.length > 8 && (
            <p className="mt-3 text-xs text-ink-subtle">
              And {inr(data.categories.slice(8).reduce((s, c) => s + c.amount, 0))} in {data.categories.length - 8} smaller categories.
            </p>
          )}
        </SectionCard>
      </Pair>
      <SectionCard title="Month by month">
        <ReportTable
          rows={[...data.months].reverse()}
          rowKey={(r) => r.month}
          empty="This period hasn't started yet."
          columns={[
            { label: "Month", cell: (r) => fmtMonth(r.month) },
            { label: "Revenue", cell: (r) => inr(r.revenue) },
            { label: "Costs", cell: (r) => inr(r.costs) },
            { label: "Profit", cell: (r) => <ProfitText value={r.profit} /> },
            { label: "Money in", cell: (r) => inr(r.cashIn) },
            { label: "Money out", cell: (r) => inr(r.cashOut) },
            { label: "Net GST", cell: (r) => inr(r.gstNet) },
          ]}
        />
      </SectionCard>
      <SectionCard title="By project" description={`Salaries are shared out by tasks finished on each project. ${inr(data.overhead)} of costs belong to no client or project.`}>
        <ReportTable
          rows={data.projects}
          rowKey={(r) => r.id}
          empty="No project had revenue or costs in this period."
          columns={[
            {
              label: "Project",
              cell: (r) => (
                <Link href={`/dashboard/finance/projects/${r.id}`} className="hover:underline">
                  {r.name}
                </Link>
              ),
            },
            { label: "Client", left: true, cell: (r) => r.client ?? "Internal" },
            { label: "Revenue", cell: (r) => inr(r.revenue) },
            { label: "Costs", cell: (r) => inr(r.costs) },
            { label: "Profit", cell: (r) => <ProfitText value={r.profit} /> },
            { label: "Margin", cell: (r) => percent(r.margin) },
          ]}
        />
      </SectionCard>
    </div>
  );
}
