"use client";

import { CalendarClock, FileCheck2, FileText, Hourglass, Percent, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { useLinkParam } from "@/hooks/useLinkParam";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { ProposalDetail, ProposalStatus, ProposalSummary } from "@/types/proposals";

import { Banner } from "../inventory/shared";
import { LibraryTab } from "./LibraryTab";
import { OutcomeDialog, SendProposalDialog } from "./ProposalDialogs";
import { ProposalEditor } from "./ProposalEditor";
import { ProposalSettingsTab } from "./ProposalSettingsTab";
import { ProposalSheet } from "./ProposalSheet";
import { STATUS_META, fmtDate, fmtWhen, inr, inrShort } from "./proposalOptions";

type Tab = "proposals" | "library" | "settings";
type Filter = "open" | "all" | ProposalStatus;
type Row = ProposalSummary & { clientName: string; ownerName: string };

export function ProposalsView() {
  const router = useRouter();
  const params = useSearchParams();
  const canView = usePermission("proposals.view");
  const canManage = usePermission("proposals.view", "proposals.manage");
  const { data, error, reload } = useApiData(api.proposals);

  const tab: Tab = (["library", "settings"] as Tab[]).includes(params.get("tab") as Tab) ? (params.get("tab") as Tab) : "proposals";
  const setTab = (t: Tab) => router.replace(t === "proposals" ? "/dashboard/proposals" : `/dashboard/proposals?tab=${t}`);

  // ?new=1&deal=…&client=… opens a new proposal (from the CRM); ?proposal=… opens one.
  const preset = params.get("new") ? { dealId: params.get("deal"), clientId: params.get("client") } : null;
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useLinkParam("proposal");
  const [editor, setEditor] = useState<{ proposal: ProposalDetail | null; preset?: typeof preset } | null>(preset && canManage ? { proposal: null, preset } : null);
  const [sending, setSending] = useState<ProposalDetail | null>(null);
  const [outcome, setOutcome] = useState<{ proposal: ProposalDetail; outcome: "accepted" | "declined" } | null>(null);
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const [defaultMessage, setDefaultMessage] = useState<string | null>(null);

  const refresh = () => {
    reload();
    setVersion((v) => v + 1);
  };

  if (!canView) {
    return (
      <>
        <PageHeader title="Proposals" />
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState icon={FileText} title="You don’t have access to proposals" description="Ask an admin for Proposals access in Settings → Roles." />
        </div>
      </>
    );
  }

  const all = data?.proposals ?? [];
  const isOpen = (p: ProposalSummary) => p.status === "sent" || p.status === "viewed";
  const count = (f: Filter) => (f === "all" ? all.length : f === "open" ? all.filter(isOpen).length : all.filter((p) => p.status === f).length);
  const rows: Row[] = all
    .filter((p) => (filter === "all" ? true : filter === "open" ? isOpen(p) : p.status === filter))
    .map((p) => ({ ...p, clientName: p.company ?? "", ownerName: p.owner?.name ?? "" }));

  const openSend = async (p: ProposalDetail) => {
    if (defaultMessage === null) api.proposalSettings().then((s) => setDefaultMessage(s.emailMessage), () => {});
    setSending(p);
  };

  const columns: Column<Row>[] = [
    {
      id: "number",
      header: "Proposal",
      sortKey: "number",
      cell: (p) => (
        <button type="button" onClick={() => setOpenId(p.id)} className="text-left">
          <p className="font-medium hover:underline">{p.title}</p>
          <p className="text-xs text-ink-subtle">
            {p.number}
            {p.version > 1 ? ` · v${p.version}` : ""}
          </p>
        </button>
      ),
    },
    {
      id: "client",
      header: "Client",
      sortKey: "clientName",
      cell: (p) => (
        <div>
          <p>{p.company ?? "—"}</p>
          {p.recipientName && <p className="text-xs text-ink-subtle">{p.recipientName}</p>}
        </div>
      ),
    },
    { id: "value", header: "Value", sortKey: "value", align: "right", cell: (p) => <span className="tabular-nums">{inr(p.value)}</span> },
    {
      id: "status",
      header: "Status",
      sortKey: "status",
      cell: (p) => (
        <div className="grid gap-0.5">
          <StatusPill {...STATUS_META[p.status]} />
          {p.status === "viewed" && p.lastViewedAt && <span className="text-xs text-ink-subtle">{p.viewCount}× · {fmtWhen(p.lastViewedAt)}</span>}
        </div>
      ),
    },
    { id: "sent", header: "Sent", sortKey: "sentAt", className: "hidden md:table-cell", cell: (p) => (p.sentAt ? fmtDate(p.sentAt) : "—") },
    {
      id: "valid",
      header: "Valid until",
      sortKey: "validUntil",
      className: "hidden lg:table-cell",
      cell: (p) => <span className={p.status === "expired" ? "text-amber-700" : ""}>{fmtDate(p.validUntil)}</span>,
    },
    { id: "owner", header: "Owner", sortKey: "ownerName", className: "hidden xl:table-cell", cell: (p) => p.owner?.name ?? "—" },
  ];

  return (
    <>
      <PageHeader
        title="Proposals"
        description="Made from your own templates, priced with GST, sent with a link the client can accept online."
        actions={
          canManage && (
            <Button className="rounded-full" onClick={() => setEditor({ proposal: null })}>
              <Plus /> New proposal
            </Button>
          )
        }
      />
      {error && <Banner tone="error">{error}</Banner>}

      <FilterTabs<Tab>
        value={tab}
        onChange={setTab}
        className="self-start"
        options={[
          { value: "proposals", label: "Proposals" },
          { value: "library", label: "Content library" },
          { value: "settings", label: "Settings" },
        ]}
      />

      {tab === "proposals" &&
        (!data ? (
          <Skeleton className="h-96 rounded-2xl" />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Awaiting reply" value={inrShort(data.stats.awaitingValue)} icon={Hourglass} accent="blue" hint={`${data.stats.awaiting} sent or viewed`} />
              <StatCard label="Accepted this month" value={inrShort(data.stats.acceptedThisMonth)} icon={FileCheck2} accent="lime" />
              <StatCard label="Acceptance rate" value={data.stats.acceptRate != null ? `${data.stats.acceptRate}%` : "—"} icon={Percent} accent="purple" hint="of answered proposals" />
              <StatCard label="Expiring in 7 days" value={String(data.stats.expiringSoon)} icon={CalendarClock} accent="purple" hint="still waiting" />
            </div>
            {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
            <DataTable
              data={rows}
              columns={columns}
              getRowId={(p) => p.id}
              searchKeys={["title", "number", "clientName", "recipientName", "ownerName"]}
              searchPlaceholder="Search proposals…"
              pageSize={15}
              initialSort={{ key: "number", direction: "desc" }}
              emptyTitle={all.length ? "No proposals here" : "No proposals yet"}
              toolbar={
                <FilterTabs<Filter>
                  value={filter}
                  onChange={setFilter}
                  options={(["all", "draft", "open", "accepted", "declined", "expired"] as Filter[]).map((f) => ({
                    value: f,
                    label: f === "all" ? "All" : f === "open" ? "Awaiting reply" : STATUS_META[f as ProposalStatus].label,
                    count: count(f),
                  }))}
                />
              }
            />
          </>
        ))}
      {tab === "library" && <LibraryTab canManage={canManage} />}
      {tab === "settings" && <ProposalSettingsTab canManage={canManage} />}

      <ProposalSheet
        proposalId={openId}
        version={version}
        canManage={canManage}
        onClose={() => setOpenId(null)}
        onEdit={(p) => setEditor({ proposal: p })}
        onSend={(p) => void openSend(p)}
        onOutcome={(p, o) => setOutcome({ proposal: p, outcome: o })}
        onChanged={() => reload()}
      />
      <ProposalEditor
        open={!!editor}
        onOpenChange={(o) => !o && setEditor(null)}
        proposal={editor?.proposal ?? null}
        preset={editor?.preset}
        onSaved={(p, created) => {
          refresh();
          setOpenId(p.id);
          setNotice({ tone: "success", text: created ? `${p.number} created. Polish the text in the editor, then send it.` : `${p.number} saved` });
        }}
      />
      <SendProposalDialog
        proposal={sending}
        defaultMessage={defaultMessage}
        onOpenChange={(o) => !o && setSending(null)}
        onDone={(p, message, delivered) => {
          refresh();
          setNotice({ tone: delivered ? "success" : "warning", text: message });
          void p;
        }}
      />
      <OutcomeDialog
        state={outcome}
        onOpenChange={(o) => !o && setOutcome(null)}
        onDone={(p) => {
          refresh();
          setNotice({ tone: "success", text: `${p.number} marked ${p.status}` });
        }}
      />
    </>
  );
}
