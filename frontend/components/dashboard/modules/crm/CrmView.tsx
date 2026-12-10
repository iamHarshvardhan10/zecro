"use client";

import { Handshake, Target, Trophy, Users } from "lucide-react";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/format";
import { useAppSelector } from "@/redux/hooks";
import { selectClients, selectLeads } from "@/redux/slices/crmSlice";

import { AddClientDialog } from "./AddClientDialog";
import { ClientsTable } from "./ClientsTable";
import { LeadsPipeline } from "./LeadsPipeline";

export function CrmView() {
  const clients = useAppSelector(selectClients);
  const leads = useAppSelector(selectLeads);

  const openLeads = leads.filter((lead) => lead.stage !== "won" && lead.stage !== "lost");
  const won = leads.filter((lead) => lead.stage === "won").length;
  const closed = leads.filter((lead) => lead.stage === "won" || lead.stage === "lost").length;
  const winRate = closed ? Math.round((won / closed) * 100) : 0;

  return (
    <>
      <PageHeader
        title="CRM"
        description="Manage clients, track leads and move deals through your pipeline."
        actions={<AddClientDialog />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active clients" value={String(clients.filter((c) => c.status === "active").length)} change={6.3} hint="this quarter" icon={Users} accent="purple" />
        <StatCard label="Open deals" value={String(openLeads.length)} change={3.1} hint="in pipeline" icon={Handshake} accent="blue" />
        <StatCard label="Pipeline value" value={formatCurrency(openLeads.reduce((s, l) => s + l.value, 0))} change={9.4} hint="unweighted" icon={Target} accent="lime" />
        <StatCard label="Win rate" value={`${winRate}%`} change={1.8} hint="closed deals" icon={Trophy} accent="purple" />
      </div>

      <Tabs defaultValue="pipeline" className="gap-4">
        <TabsList>
          <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
          <TabsTrigger value="clients">Clients</TabsTrigger>
        </TabsList>
        <TabsContent value="pipeline">
          <LeadsPipeline />
        </TabsContent>
        <TabsContent value="clients">
          <ClientsTable />
        </TabsContent>
      </Tabs>
    </>
  );
}
