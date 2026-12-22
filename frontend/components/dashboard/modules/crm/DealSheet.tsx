"use client";

import { Building2, FileText, FolderKanban, Pencil, Trash2, Trophy, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { CrmMember, DealDetail } from "@/types/crm";

import { Banner, DetailGrid } from "../inventory/shared";
import { ActivityPanel } from "./ActivityPanel";
import { OPEN_STAGES, STAGE_META, errorMessage, fmtDate, inr } from "./crmOptions";

type Props = {
  dealId: string | null;
  version: number;
  members: CrmMember[];
  canManage: boolean;
  onClose: () => void;
  onEdit: (d: DealDetail) => void;
  onWin: (d: DealDetail) => void;
  onLose: (d: DealDetail) => void;
  onOpenClient: (id: string) => void;
  onChanged: () => void;
};

export function DealSheet({ dealId, version, members, canManage, onClose, onEdit, onWin, onLose, onOpenClient, onChanged }: Props) {
  const canProposal = usePermission("proposals.view", "proposals.manage");
  const [deal, setDeal] = useState<DealDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!dealId) return;
    let cancelled = false;
    api.deal(dealId).then(
      (d) => {
        if (cancelled) return;
        setDeal(d);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [dealId, version, reload]);

  const d = deal && deal.id === dealId ? deal : null;
  const isOpen = d ? OPEN_STAGES.includes(d.stage) : false;

  return (
    <Sheet open={!!dealId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {!d ? (
          <div className="p-6">{error ? <Banner tone="error">{error}</Banner> : <Skeleton className="h-80 rounded-xl" />}</div>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-2">
                {d.title} <StatusPill tone={STAGE_META[d.stage].tone} label={STAGE_META[d.stage].label} />
              </SheetTitle>
              <SheetDescription>
                {inr(d.value)} · {d.probability}% · {d.client ? d.client.name : `${d.company ?? "—"} (prospect)`}
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-5 px-4 pb-8">
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  {isOpen && (
                    <>
                      <Button size="sm" onClick={() => onWin(d)}>
                        <Trophy /> Won
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => onLose(d)}>
                        <XCircle /> Lost
                      </Button>
                    </>
                  )}
                  {isOpen && canProposal && (
                    <Button size="sm" variant="outline" render={<Link href={`/dashboard/proposals?new=1&deal=${d.id}`} />}>
                      <FileText /> New proposal
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => onEdit(d)}>
                    <Pencil /> Edit
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
                    <Trash2 /> Delete
                  </Button>
                </div>
              )}
              {d.stage === "lost" && d.lostReason && <Banner tone="warning">Lost: {d.lostReason}</Banner>}
              {d.client && (
                <button type="button" onClick={() => onOpenClient(d.client!.id)} className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-left text-sm hover:bg-surface/70">
                  <Building2 className="size-4 text-ink-muted" /> <span className="font-medium">{d.client.name}</span>
                  <span className="text-xs text-ink-subtle">Open client →</span>
                </button>
              )}
              {d.projects.length > 0 && (
                <div className="grid gap-1">
                  {d.projects.map((p) => (
                    <Link key={p.id} href="/dashboard/projects" className="flex items-center gap-2 rounded-xl bg-brand-blue-soft px-3 py-2 text-sm text-[#2f5f9e]">
                      <FolderKanban className="size-4" /> Project: {p.name}
                    </Link>
                  ))}
                </div>
              )}
              <DetailGrid
                rows={[
                  ["Contact", [d.contact, d.contactEmail, d.contactPhone].filter(Boolean).join(" · ") || "—"],
                  ["Expected close", `${fmtDate(d.expectedClose)}${d.overdueClose ? " (passed)" : ""}`],
                  ["Owner", d.owner?.name ?? "—"],
                  ["Source", d.source ?? "—"],
                  ...(d.closedAt ? ([["Closed", fmtDate(d.closedAt)]] as [string, string][]) : []),
                  ...(d.notes ? ([["Notes", d.notes]] as [string, string][]) : []),
                ]}
              />
              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Activity</h3>
                <ActivityPanel
                  activities={d.activities}
                  target={{ dealId: d.id }}
                  members={members}
                  canManage={canManage}
                  onChange={() => {
                    setReload((n) => n + 1);
                    onChanged();
                  }}
                />
              </section>
            </div>
            <ConfirmDialog
              open={deleting}
              onOpenChange={setDeleting}
              title={`Delete ${d.title}?`}
              description="The deal and its activity are removed. A client made from it, and any project, stay."
              confirmLabel="Delete"
              destructive
              onConfirm={async () => {
                await api.deleteDeal(d.id);
                onClose();
                onChanged();
              }}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
