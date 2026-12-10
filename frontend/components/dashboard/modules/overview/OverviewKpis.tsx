"use client";

import { Banknote, FolderKanban, Hourglass, Target } from "lucide-react";

import { StatCard } from "@/components/dashboard/common/StatCard";
import { PROJECTS } from "@/data/mock/work";
import { formatCurrency } from "@/lib/format";
import { useAppSelector } from "@/redux/hooks";
import { selectLeads } from "@/redux/slices/crmSlice";
import { selectInvoices } from "@/redux/slices/financeSlice";

export function OverviewKpis() {
  const invoices = useAppSelector(selectInvoices);
  const leads = useAppSelector(selectLeads);

  const collected = invoices
    .filter((invoice) => invoice.status === "paid")
    .reduce((sum, invoice) => sum + invoice.amount, 0);
  const outstanding = invoices
    .filter((invoice) => invoice.status === "sent" || invoice.status === "overdue")
    .reduce((sum, invoice) => sum + invoice.amount, 0);
  const pipeline = leads
    .filter((lead) => lead.stage !== "won" && lead.stage !== "lost")
    .reduce((sum, lead) => sum + lead.value * (lead.probability / 100), 0);
  const activeProjects = PROJECTS.filter((project) => project.status === "active").length;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Collected this month" value={formatCurrency(collected)} change={12.4} hint="vs last month" icon={Banknote} accent="lime" />
      <StatCard label="Outstanding" value={formatCurrency(outstanding)} change={-4.1} hint="vs last month" icon={Hourglass} accent="blue" invertTrend />
      <StatCard label="Weighted pipeline" value={formatCurrency(pipeline)} change={8.2} hint="open deals" icon={Target} accent="purple" />
      <StatCard label="Active projects" value={String(activeProjects)} change={2} hint={`${PROJECTS.length} total`} icon={FolderKanban} accent="lime" />
    </div>
  );
}
