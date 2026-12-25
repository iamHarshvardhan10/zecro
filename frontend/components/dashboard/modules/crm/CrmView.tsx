"use client";

import { BellRing, Building2, Handshake, Plus, Target, Trophy, Users } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { KanbanBoard } from "@/components/dashboard/common/KanbanBoard";
import { MoveToMenu } from "@/components/dashboard/common/MoveToMenu";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { useLinkParam } from "@/hooks/useLinkParam";
import { usePermission, useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Activity, ClientDetail, ClientRow, Deal, DealResult, DealStage } from "@/types/crm";

import { Banner } from "../inventory/shared";
import { ActivityPanel } from "./ActivityPanel";
import { ClientDialog } from "./ClientDialog";
import { ClientSheet } from "./ClientSheet";
import { CLIENT_STATUS, STAGES, dueLabel, errorMessage, fmtDate, inr, inrShort } from "./crmOptions";
import { DealDialog, LostDialog, WonDialog } from "./DealDialogs";
import { DealSheet } from "./DealSheet";

type Tab = "pipeline" | "clients" | "followups";
const load = () => Promise.all([api.crmOverview(), api.deals(), api.clients(), api.crmMembers()]);
const MINE = "mine";
const EVERYONE = "all";

export function CrmView() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const canView = usePermission("crm.view");
  const canManage = usePermission("crm.view", "crm.manage");
  const { data, error, reload } = useApiData(load);

  const tab: Tab = (["pipeline", "clients", "followups"] as Tab[]).includes(params.get("tab") as Tab) ? (params.get("tab") as Tab) : "pipeline";
  const setTab = (t: Tab) => router.replace(t === "pipeline" ? "/dashboard/crm" : `/dashboard/crm?tab=${t}`);

  const [owner, setOwner] = useState(EVERYONE);
  const [query, setQuery] = useState("");
  const [dealDialog, setDealDialog] = useState<{ deal: Deal | null; clientId?: string | null; stage?: DealStage } | null>(null);
  const [clientDialog, setClientDialog] = useState<{ client: ClientDetail | null } | null>(null);
  // ?deal=… and ?client=… open a record (search, notifications).
  const [openDeal, setOpenDeal] = useLinkParam("deal");
  const [openClient, setOpenClient] = useLinkParam("client");
  const [version, setVersion] = useState(0);
  const [won, setWon] = useState<DealResult | null>(null);
  const [losing, setLosing] = useState<Deal | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [followUps, setFollowUps] = useState<"mine" | "all">("mine");

  const refresh = () => {
    reload();
    setVersion((v) => v + 1);
  };

  const [overview, deals, clients, members] = data ?? [null, [] as Deal[], [] as ClientRow[], []];

  const shownDeals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deals.filter(
      (d) =>
        (owner === EVERYONE || (owner === MINE ? d.owner?.id === session.user.id : d.owner?.id === owner)) &&
        (!q || [d.title, d.company, d.contact, d.owner?.name].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [deals, owner, query, session.user.id]);

  if (!canView) {
    return (
      <>
        <PageHeader title="CRM" />
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState icon={Building2} title="You don’t have access to the CRM" description="Ask an admin for CRM access in Settings → Roles." />
        </div>
      </>
    );
  }

  const move = async (deal: Deal, stage: DealStage) => {
    if (deal.stage === stage) return;
    if (stage === "lost") return setLosing(deal);
    try {
      const r = await api.updateDeal(deal.id, { stage });
      refresh();
      if (stage === "won") setWon(r);
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    }
  };

  const onDealSaved = (r: DealResult, created: boolean) => {
    refresh();
    if (r.deal.stage === "won" && (created || r.clientCreated)) setWon(r);
    else setNotice({ tone: "success", text: created ? `Deal “${r.deal.title}” added` : `Deal “${r.deal.title}” saved` });
  };

  const ownerOptions = [
    { value: EVERYONE, label: overview?.seesAll ? "Everyone’s deals" : "All I can see" },
    { value: MINE, label: "My deals" },
    ...(overview?.seesAll ? members.filter((m) => m.id !== session.user.id).map((m) => ({ value: m.id, label: m.name })) : []),
  ];

  const clientColumns: Column<ClientRow & { ownerName: string; contactName: string }>[] = [
    {
      id: "name",
      header: "Client",
      sortKey: "name",
      cell: (c) => (
        <button type="button" onClick={() => setOpenClient(c.id)} className="text-left">
          <p className="font-medium hover:underline">{c.name}</p>
          <p className="text-xs text-ink-subtle">{[c.industry, c.city].filter(Boolean).join(" · ") || "—"}</p>
        </button>
      ),
    },
    {
      id: "contact",
      header: "Main contact",
      sortKey: "contactName",
      className: "hidden md:table-cell",
      cell: (c) =>
        c.primaryContact ? (
          <div>
            <p>{c.primaryContact.name}</p>
            <p className="text-xs text-ink-subtle">{c.primaryContact.email ?? c.primaryContact.phone ?? ""}</p>
          </div>
        ) : (
          <span className="text-ink-subtle">—</span>
        ),
    },
    { id: "owner", header: "Owner", sortKey: "ownerName", cell: (c) => c.owner?.name ?? "—", className: "hidden lg:table-cell" },
    {
      id: "projects",
      header: "Projects",
      align: "right",
      cell: (c) => (
        <span className="tabular-nums">
          {c.projects.total}
          {c.projects.active ? <span className="text-xs text-ink-subtle"> · {c.projects.active} running</span> : null}
        </span>
      ),
    },
    {
      id: "pipeline",
      header: "Open deals",
      sortKey: "openValue",
      align: "right",
      className: "hidden sm:table-cell",
      cell: (c) => (c.openDeals ? <span className="tabular-nums">{inrShort(c.openValue)} · {c.openDeals}</span> : <span className="text-ink-subtle">—</span>),
    },
    { id: "won", header: "Won", sortKey: "wonValue", align: "right", cell: (c) => <span className="tabular-nums">{c.wonValue ? inrShort(c.wonValue) : "—"}</span> },
    { id: "last", header: "Last activity", sortKey: "lastActivityAt", className: "hidden xl:table-cell", cell: (c) => (c.lastActivityAt ? fmtDate(c.lastActivityAt) : "—") },
    { id: "status", header: "Status", sortKey: "status", cell: (c) => <StatusPill {...CLIENT_STATUS[c.status]} /> },
  ];

  return (
    <>
      <PageHeader
        title="CRM"
        description="Win deals, keep client details and follow-ups in one place; every project belongs to a client."
        actions={
          canManage && (
            <>
              <Button variant="outline" className="rounded-full" onClick={() => setClientDialog({ client: null })}>
                <Building2 /> New client
              </Button>
              <Button className="rounded-full" onClick={() => setDealDialog({ deal: null })}>
                <Plus /> New deal
              </Button>
            </>
          )
        }
      />

      {error && <Banner tone="error">{error}</Banner>}
      {!data ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Pipeline" value={inrShort(overview!.pipelineValue)} icon={Target} accent="blue" hint={`${overview!.openDeals} open · ${inrShort(overview!.weightedValue)} weighted`} />
            <StatCard label="Won this month" value={inrShort(overview!.wonThisMonth)} icon={Trophy} accent="lime" hint={overview!.winRate != null ? `${overview!.winRate}% win rate, 90 days` : "no closed deals yet"} />
            <StatCard label="Active clients" value={String(overview!.activeClients)} icon={Users} accent="purple" hint={overview!.seesAll ? "in the organization" : "that you look after"} />
            <StatCard
              label="My follow-ups"
              value={String(overview!.myFollowUps.due)}
              icon={BellRing}
              accent="purple"
              hint={`due today or overdue · ${overview!.myFollowUps.total} open`}
            />
          </div>

          {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterTabs<Tab>
              value={tab}
              onChange={setTab}
              options={[
                { value: "pipeline", label: "Pipeline", count: deals.filter((d) => !["won", "lost"].includes(d.stage)).length },
                { value: "clients", label: "Clients", count: clients.length },
                { value: "followups", label: "Follow-ups", count: overview!.myFollowUps.total },
              ]}
            />
            {tab === "pipeline" && (
              <div className="flex flex-wrap gap-2">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search deals…" className="h-9 w-48" aria-label="Search deals" />
                <SelectField aria-label="Owner" value={owner} onChange={setOwner} options={ownerOptions} className="w-44" />
              </div>
            )}
          </div>

          {tab === "pipeline" && (
            <>
              <KanbanBoard<Deal, DealStage>
                layout="wrap"
                columns={STAGES.map((s) => ({ id: s.value, label: s.label, tone: s.tone }))}
                items={shownDeals}
                getItemId={(d) => d.id}
                getColumnId={(d) => d.stage}
                onMove={(id, stage) => {
                  const deal = deals.find((d) => d.id === id);
                  if (deal && canManage) void move(deal, stage);
                }}
                renderColumnMeta={(items) => (items.length ? inrShort(items.reduce((s, d) => s + d.value, 0)) : null)}
                renderCard={(d) => (
                  <div className="grid gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <button type="button" onClick={() => setOpenDeal(d.id)} className="min-w-0 text-left">
                        <p className="truncate text-sm font-medium hover:underline">{d.title}</p>
                        <p className="truncate text-xs text-ink-subtle">{d.client?.name ?? d.company ?? "—"}</p>
                      </button>
                      {canManage && (
                        <MoveToMenu<DealStage>
                          current={d.stage}
                          options={STAGES.map((s) => ({ id: s.value, label: s.label }))}
                          onMove={(stage) => void move(d, stage)}
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium tabular-nums text-ink">{inr(d.value)}</span>
                      <span className="text-ink-subtle">{d.probability}%</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-ink-subtle">
                      <span className={cn(d.overdueClose && "text-red-600")}>{d.expectedClose ? `Close ${fmtDate(d.expectedClose)}` : "No close date"}</span>
                      {d.owner && <UserAvatar name={d.owner.name} size="sm" />}
                    </div>
                    {d.nextFollowUp && (
                      <p className={cn("text-xs", new Date(d.nextFollowUp) < new Date() ? "text-red-600" : "text-ink-muted")}>Follow-up {dueLabel(d.nextFollowUp).toLowerCase()}</p>
                    )}
                    {d.stage === "won" && d.projects.length === 0 && <p className="text-xs text-[#55700a]">No project yet</p>}
                  </div>
                )}
              />
              <p className="text-xs text-ink-muted">Drag a deal to another stage. Won and lost deals stay here for 90 days, and always on their client.</p>
            </>
          )}

          {tab === "clients" && (
            <DataTable
              data={clients.map((c) => ({ ...c, ownerName: c.owner?.name ?? "", contactName: c.primaryContact?.name ?? "" }))}
              columns={clientColumns}
              getRowId={(c) => c.id}
              searchKeys={["name", "industry", "city", "ownerName", "contactName", "gstin"]}
              searchPlaceholder="Search clients…"
              pageSize={20}
              initialSort={{ key: "name", direction: "asc" }}
              emptyTitle={overview!.seesAll ? "No clients yet" : "No clients assigned to you yet"}
            />
          )}

          {tab === "followups" && (
            <FollowUps scope={followUps} onScope={setFollowUps} seesAll={overview!.seesAll} members={members} canManage={canManage} version={version} onChanged={refresh} />
          )}
        </>
      )}

      <DealDialog
        open={!!dealDialog}
        onOpenChange={(o) => !o && setDealDialog(null)}
        deal={dealDialog?.deal ?? null}
        clientId={dealDialog?.clientId}
        defaultStage={dealDialog?.stage}
        clients={clients}
        members={members}
        seesAll={!!overview?.seesAll}
        onSaved={onDealSaved}
      />
      <ClientDialog
        open={!!clientDialog}
        onOpenChange={(o) => !o && setClientDialog(null)}
        client={clientDialog?.client ?? null}
        members={members}
        seesAll={!!overview?.seesAll}
        onSaved={(c, created) => {
          refresh();
          setNotice({ tone: "success", text: created ? `${c.name} added` : `${c.name} saved` });
          if (created) setOpenClient(c.id);
        }}
      />
      <DealSheet
        dealId={openDeal}
        version={version}
        members={members}
        canManage={canManage}
        onClose={() => setOpenDeal(null)}
        onEdit={(d) => setDealDialog({ deal: d })}
        onWin={(d) => void move(d, "won")}
        onLose={(d) => setLosing(d)}
        onOpenClient={(id) => {
          setOpenDeal(null);
          setOpenClient(id);
        }}
        onChanged={refresh}
      />
      <ClientSheet
        clientId={openClient}
        version={version}
        members={members}
        canManage={canManage}
        onClose={() => setOpenClient(null)}
        onEdit={(c) => setClientDialog({ client: c })}
        onNewDeal={(clientId) => setDealDialog({ deal: null, clientId })}
        onOpenDeal={(id) => {
          setOpenClient(null);
          setOpenDeal(id);
        }}
        onChanged={refresh}
      />
      <LostDialog
        deal={losing}
        onOpenChange={(o) => !o && setLosing(null)}
        onDone={(r) => {
          refresh();
          setNotice({ tone: "success", text: `“${r.deal.title}” marked lost` });
        }}
      />
      <WonDialog
        result={won}
        onOpenChange={(o) => !o && setWon(null)}
        onProjectCreated={() => {
          refresh();
          setNotice({ tone: "success", text: "Project started and linked to the client" });
        }}
      />
    </>
  );
}

function FollowUps({
  scope,
  onScope,
  seesAll,
  members,
  canManage,
  version,
  onChanged,
}: {
  scope: "mine" | "all";
  onScope: (s: "mine" | "all") => void;
  seesAll: boolean;
  members: { id: string; name: string; designation: string | null }[];
  canManage: boolean;
  version: number;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<Activity[] | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api.crmActivities({ followUps: true, mine: scope === "mine" }).then(
      (list) => !cancelled && setItems(list),
      () => !cancelled && setItems([]),
    );
    return () => {
      cancelled = true;
    };
  }, [scope, version, reload]);

  return (
    <div className="grid gap-3">
      <FilterTabs
        value={scope}
        onChange={onScope}
        className="self-start"
        options={[
          { value: "mine", label: "Mine" },
          { value: "all", label: seesAll ? "Everyone’s" : "All I can see" },
        ]}
      />
      {!items ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState icon={BellRing} title="No follow-ups" description="Add one from a deal or client: “Follow-up to do” when logging an activity." />
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-white px-4">
          <ActivityPanel
            activities={items}
            target={{}}
            members={members}
            canManage={canManage}
            onChange={() => {
              onChanged();
              setReload((n) => n + 1);
            }}
          />
        </div>
      )}
      <p className="text-xs text-ink-muted">
        <Handshake className="mr-1 inline size-3.5" />
        Each follow-up shows the deal it belongs to; open the deal from the Pipeline to see the full history.
      </p>
    </div>
  );
}
