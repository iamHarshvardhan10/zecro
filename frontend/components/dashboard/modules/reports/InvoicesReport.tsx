import { AlertTriangle, Banknote, Clock, Receipt } from "lucide-react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import type { InvoicesReport as Data } from "@/types/reports";

import { MonthChart, Pair, RankedBars, ReportTable, StatRow, days, inr, plural, trend } from "./reportParts";

export function InvoicesReport({ data, compared }: { data: Data; compared: string }) {
  const { totals: t, now } = data;
  return (
    <div className="grid gap-6">
      <StatRow>
        <StatCard label="Invoiced" value={inr(t.invoiced)} icon={Receipt} accent="purple" change={trend(data.change.invoiced)} hint={data.change.invoiced == null ? plural(t.count, "invoice") : compared} />
        <StatCard label="Received" value={inr(t.received)} icon={Banknote} accent="lime" change={trend(data.change.received)} hint={data.change.received == null ? `Including ${inr(t.tds)} TDS` : compared} />
        <StatCard label="Unpaid today" value={inr(now.owed)} icon={AlertTriangle} accent="blue" hint={now.overdueCount ? `${inr(now.overdue)} overdue on ${plural(now.overdueCount, "invoice")}` : "Nothing overdue"} />
        <StatCard label="Time to get paid" value={days(t.daysToPay)} icon={Clock} accent="purple" hint="From invoice date to full payment" />
      </StatRow>
      <Pair>
        <SectionCard title="Invoiced and received" description="Including GST, less credit notes. Received includes TDS.">
          <MonthChart rows={data.months} series={[{ key: "invoiced", label: "Invoiced" }, { key: "received", label: "Received" }]} money empty="Nothing invoiced or received in this period." />
        </SectionCard>
        <SectionCard title="How late unpaid invoices are" description="Every unpaid invoice, as of today">
          <RankedBars rows={now.ages.map((a) => ({ key: a.key, label: a.label, value: a.amount, note: plural(a.count, "invoice") }))} format={inr} empty="Every invoice is paid." />
        </SectionCard>
      </Pair>
      <SectionCard title="By client" description={`Invoiced and received in the period; unpaid is as of today. GST on these invoices: ${inr(t.gst)}.`}>
        <ReportTable
          rows={data.clients}
          rowKey={(r) => r.key}
          empty="No invoices or payments in this period."
          columns={[
            { label: "Client", cell: (r) => r.label },
            { label: "Invoiced", cell: (r) => inr(r.invoiced) },
            { label: "Received", cell: (r) => inr(r.received) },
            { label: "Unpaid today", cell: (r) => inr(r.owed) },
          ]}
        />
      </SectionCard>
    </div>
  );
}
