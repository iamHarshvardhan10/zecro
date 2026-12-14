import { CtaLink } from "@/components/common/CtaLink";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { RevenueAreaChart } from "@/components/dashboard/charts/RevenueAreaChart";
import { DiscussionPoints } from "@/components/dashboard/modules/overview/DiscussionPoints";
import { OverviewKpis } from "@/components/dashboard/modules/overview/OverviewKpis";
import { PipelineCard } from "@/components/dashboard/modules/overview/PipelineCard";
import { RecentActivity } from "@/components/dashboard/modules/overview/RecentActivity";
import { TasksDueSoon } from "@/components/dashboard/modules/overview/TasksDueSoon";
import { TopClients } from "@/components/dashboard/modules/overview/TopClients";
import { UpcomingEvents } from "@/components/dashboard/modules/overview/UpcomingEvents";
import { Greeting } from "@/components/dashboard/modules/overview/Greeting";
import { CASH_FLOW } from "@/data/mock/finance";
import { RECENT_ACTIVITY } from "@/data/mock/operations";
import { CALENDAR_EVENTS } from "@/data/mock/work";

export default function DashboardOverviewPage() {
  return (
    <>
      <PageHeader
        title={<Greeting />}
        description="Here's what's happening across your business today."
        actions={<CtaLink href="/dashboard/crm">Add client</CtaLink>}
      />

      <OverviewKpis />

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard
          title="Revenue vs expenses"
          description="Last 12 months"
          className="xl:col-span-2"
        >
          <RevenueAreaChart data={CASH_FLOW} />
        </SectionCard>
        <UpcomingEvents events={CALENDAR_EVENTS} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <PipelineCard />
        <TasksDueSoon />
        <TopClients />
      </div>

      <DiscussionPoints />

      <RecentActivity items={RECENT_ACTIVITY} />
    </>
  );
}
