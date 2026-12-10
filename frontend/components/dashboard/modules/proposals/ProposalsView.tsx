"use client";

import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { PROPOSAL_STATUS } from "@/constants/dashboard/status";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Proposal, ProposalStatus } from "@/types/dashboard";

const COLUMNS: Column<Proposal>[] = [
  { id: "title", header: "Proposal", sortKey: "title", cell: (p) => <span className="font-medium">{p.title}</span> },
  { id: "client", header: "Client", sortKey: "client", cell: (p) => p.client },
  { id: "status", header: "Status", sortKey: "status", cell: (p) => <StatusPill {...PROPOSAL_STATUS[p.status]} /> },
  {
    id: "owner",
    header: "Owner",
    sortKey: "owner",
    className: "hidden lg:table-cell",
    cell: (p) => (
      <span className="flex items-center gap-2">
        <UserAvatar name={p.owner} size="sm" /> {p.owner}
      </span>
    ),
  },
  { id: "sent", header: "Sent", sortKey: "sentAt", className: "hidden md:table-cell", cell: (p) => (p.sentAt ? formatDate(p.sentAt) : "—") },
  { id: "valid", header: "Valid until", sortKey: "validUntil", className: "hidden md:table-cell", cell: (p) => formatDate(p.validUntil) },
  { id: "value", header: "Value", sortKey: "value", align: "right", cell: (p) => formatCurrency(p.value) },
];

// Funnel order: each step counts proposals that reached at least that stage.
const FUNNEL: { label: string; statuses: ProposalStatus[]; className: string }[] = [
  { label: "Created", statuses: ["draft", "sent", "viewed", "accepted", "declined"], className: "bg-brand-blue-soft" },
  { label: "Sent", statuses: ["sent", "viewed", "accepted", "declined"], className: "bg-brand-blue" },
  { label: "Viewed", statuses: ["viewed", "accepted", "declined"], className: "bg-brand-purple" },
  { label: "Accepted", statuses: ["accepted"], className: "bg-brand-lime" },
];

export function ProposalsView({ proposals }: { proposals: Proposal[] }) {
  const total = proposals.length;
  const acceptedValue = proposals
    .filter((p) => p.status === "accepted")
    .reduce((sum, p) => sum + p.value, 0);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <DataTable
        data={proposals}
        columns={COLUMNS}
        getRowId={(p) => p.id}
        searchKeys={["title", "client", "owner"]}
        searchPlaceholder="Search proposals…"
        initialSort={{ key: "value", direction: "desc" }}
      />

      <SectionCard title="Conversion funnel" description={`${formatCurrency(acceptedValue)} accepted`}>
        <ul className="space-y-4">
          {FUNNEL.map((step) => {
            const count = proposals.filter((p) => step.statuses.includes(p.status)).length;
            const pct = total ? Math.round((count / total) * 100) : 0;
            return (
              <li key={step.label} className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-ink">{step.label}</span>
                  <span className="text-ink-muted">
                    {count} · {pct}%
                  </span>
                </div>
                <div className="h-8 rounded-lg bg-surface">
                  <div className={cn("h-full rounded-lg transition-all", step.className)} style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </SectionCard>
    </div>
  );
}
