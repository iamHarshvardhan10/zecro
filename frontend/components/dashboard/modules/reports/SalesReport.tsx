import { Handshake, Percent, Target, Trophy } from "lucide-react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { STAGE_META } from "@/components/dashboard/modules/crm/crmOptions";
import type { SalesReport as Data } from "@/types/reports";

import { MonthChart, Pair, RankedBars, ReportTable, StatRow, days, inr, percent, plural, trend } from "./reportParts";

export function SalesReport({ data, compared }: { data: Data; compared: string }) {
  const { totals: t, now, proposals } = data;
  return (
    <div className="grid gap-6">
      {data.ownOnly && <p className="text-xs text-ink-muted">These figures cover only your own clients and deals.</p>}
      <StatRow>
        <StatCard label="Won" value={inr(t.wonValue)} icon={Trophy} accent="lime" change={trend(data.change.wonValue)} hint={data.change.wonValue == null ? plural(t.won, "deal") : compared} />
        <StatCard label="Win rate" value={percent(t.winRate)} icon={Percent} accent="purple" hint={`${t.won} won, ${t.lost} lost`} />
        <StatCard label="Average deal won" value={t.averageDeal === null ? "—" : inr(t.averageDeal)} icon={Handshake} accent="blue" hint={t.daysToWin === null ? undefined : `${days(t.daysToWin)} from added to won`} />
        <StatCard label="Open pipeline today" value={inr(now.openValue)} icon={Target} accent="purple" hint={`${inr(now.weighted)} weighted by chance of winning`} />
      </StatRow>
      <Pair>
        <SectionCard title="Value won" description="By the month each deal was won">
          <MonthChart rows={data.months} series={[{ key: "wonValue", label: "Won" }]} money empty="No deals won in this period." />
        </SectionCard>
        <SectionCard title="Open pipeline by stage" description="As it stands today">
          <RankedBars
            rows={now.stages.map((s) => ({ key: s.stage, label: STAGE_META[s.stage].label, value: s.value, note: plural(s.count, "deal") }))}
            format={inr}
            empty="No open deals with a value."
          />
        </SectionCard>
        <SectionCard title="By salesperson" description="Deals closed in the period">
          <ReportTable
            rows={data.owners}
            rowKey={(r) => r.key}
            empty="No deals closed in this period."
            columns={[
              { label: "Owner", cell: (r) => r.label },
              { label: "Won", cell: (r) => r.won },
              { label: "Lost", cell: (r) => r.lost },
              { label: "Win rate", cell: (r) => percent(r.winRate) },
              { label: "Value won", cell: (r) => inr(r.wonValue) },
            ]}
          />
        </SectionCard>
        <SectionCard title="Where deals come from" description="Added and won in the period, by source">
          <ReportTable
            rows={data.sources}
            rowKey={(r) => r.key}
            empty="No deals added in this period."
            columns={[
              { label: "Source", cell: (r) => r.label },
              { label: "Added", cell: (r) => r.created },
              { label: "Won", cell: (r) => r.won },
              { label: "Value won", cell: (r) => inr(r.wonValue) },
            ]}
          />
        </SectionCard>
        <SectionCard title="Why deals were lost">
          <ReportTable
            rows={data.lostReasons}
            rowKey={(r) => r.key}
            empty="No deals lost in this period."
            columns={[
              { label: "Reason", cell: (r) => r.label },
              { label: "Deals", cell: (r) => r.count },
              { label: "Value", cell: (r) => inr(r.value) },
            ]}
          />
        </SectionCard>
        {proposals && (
          <SectionCard title="Proposals" description="Sent in the period. Values include GST.">
            <ReportTable
              rows={[
                { label: "Sent", value: proposals.sent },
                { label: "Accepted", value: proposals.accepted },
                { label: "Declined", value: proposals.declined },
                { label: "No answer yet", value: proposals.waiting },
                { label: "Accepted, of those answered", value: percent(proposals.acceptanceRate) },
                { label: "Value accepted", value: inr(proposals.acceptedValue) },
                { label: "Average time to an answer", value: days(proposals.daysToAnswer) },
              ]}
              rowKey={(r) => r.label}
              empty=""
              columns={[
                { label: "Proposals", cell: (r) => r.label },
                { label: "In the period", cell: (r) => r.value },
              ]}
            />
          </SectionCard>
        )}
      </Pair>
    </div>
  );
}
