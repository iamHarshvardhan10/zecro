"use client";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SimpleBarChart } from "@/components/dashboard/charts/SimpleBarChart";
import type { ChartConfig } from "@/components/ui/chart";
import { LEAD_STAGES } from "@/constants/dashboard/status";
import { useAppSelector } from "@/redux/hooks";
import { selectLeads } from "@/redux/slices/crmSlice";
import type { LeadStage } from "@/types/dashboard";

const STAGES: LeadStage[] = ["new", "qualified", "proposal", "negotiation", "won"];
const config = { value: { label: "Deal value", color: "var(--chart-1)" } } satisfies ChartConfig;

export function PipelineCard() {
  const leads = useAppSelector(selectLeads);

  const data = STAGES.map((stage) => ({
    stage: LEAD_STAGES[stage].label,
    value: leads.filter((lead) => lead.stage === stage).reduce((sum, lead) => sum + lead.value, 0),
  }));

  return (
    <SectionCard title="Sales pipeline" description="Deal value by stage">
      <SimpleBarChart data={data} categoryKey="stage" config={config} />
    </SectionCard>
  );
}
