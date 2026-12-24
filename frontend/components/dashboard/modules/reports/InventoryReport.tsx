import { ArrowDownLeft, ArrowUpRight, Boxes, ShoppingCart } from "lucide-react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import type { InventoryReport as Data } from "@/types/reports";

import { MonthChart, Pair, RankedBars, ReportTable, StatRow, fmtNumber, inr, plural } from "./reportParts";

export function InventoryReport({ data }: { data: Data }) {
  const { totals: t, now } = data;
  return (
    <div className="grid gap-6">
      <StatRow>
        <StatCard label="Stock value today" value={inr(now.stockValue)} icon={Boxes} accent="purple" hint={now.low + now.out ? `${now.low} low, ${now.out} out of stock` : `${plural(now.stockItems, "item")}, none low`} />
        <StatCard label="Stock used" value={inr(t.used)} icon={ArrowUpRight} accent="blue" hint="At cost" />
        <StatCard label="Stock received" value={inr(t.received)} icon={ArrowDownLeft} accent="lime" hint="At cost" />
        <StatCard label="Ordered from suppliers" value={inr(t.ordered)} icon={ShoppingCart} accent="purple" hint={`${plural(t.orders, "purchase order")}, including GST`} />
      </StatRow>
      <Pair>
        <SectionCard title="Received and used" description="Value at cost">
          <MonthChart rows={data.months} series={[{ key: "received", label: "Received" }, { key: "used", label: "Used" }]} money empty="No stock moved in this period." />
        </SectionCard>
        <SectionCard title="Stock value by location" description="As of today">
          <RankedBars rows={now.locations.map((l) => ({ key: l.id, label: l.name, value: l.value }))} format={inr} empty="No stock on hand." />
        </SectionCard>
        <SectionCard title="Most used items">
          <ReportTable
            rows={data.items}
            rowKey={(r) => r.key}
            empty="No stock used in this period."
            columns={[
              { label: "Item", cell: (r) => r.label },
              { label: "Used", cell: (r) => `${fmtNumber(r.quantity)} ${r.unit}` },
              { label: "Value", cell: (r) => inr(r.value) },
            ]}
          />
        </SectionCard>
        <SectionCard title="By supplier" description="Purchase orders placed in the period, including GST">
          <ReportTable
            rows={data.suppliers}
            rowKey={(r) => r.key}
            empty="No purchase orders in this period."
            columns={[
              { label: "Supplier", cell: (r) => r.label },
              { label: "Orders", cell: (r) => r.orders },
              { label: "Total", cell: (r) => inr(r.total) },
            ]}
          />
        </SectionCard>
      </Pair>
    </div>
  );
}
