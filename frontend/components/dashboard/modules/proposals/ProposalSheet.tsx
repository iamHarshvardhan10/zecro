"use client";

import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FilePenLine,
  GitBranchPlus,
  Pencil,
  Receipt,
  Send,
  SendHorizontal,
  Trash2,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ProposalDetail } from "@/types/proposals";

import { Banner, DetailGrid } from "../inventory/shared";
import { STATUS_META, errorMessage, fmtDate, fmtWhen, inr } from "./proposalOptions";

type Props = {
  proposalId: string | null;
  version: number;
  canManage: boolean;
  onClose: () => void;
  onEdit: (p: ProposalDetail) => void;
  onSend: (p: ProposalDetail) => void;
  onOutcome: (p: ProposalDetail, outcome: "accepted" | "declined") => void;
  onChanged: (p?: ProposalDetail) => void;
};

export function ProposalSheet({ proposalId, version, canManage, onClose, onEdit, onSend, onOutcome, onChanged }: Props) {
  const [p, setP] = useState<ProposalDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!proposalId) return;
    let cancelled = false;
    api.proposal(proposalId).then(
      (d) => {
        if (cancelled) return;
        setP(d);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [proposalId, version]);

  const shown = p && p.id === proposalId ? p : null;
  const run = async (fn: () => Promise<ProposalDetail>, text: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const next = await fn();
      setP(next);
      onChanged(next);
      setNotice({ tone: "info", text });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={!!proposalId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        {!shown ? (
          <div className="p-6">{error ? <Banner tone="error">{error}</Banner> : <Skeleton className="h-96 rounded-xl" />}</div>
        ) : (
          <Body
            p={shown}
            canManage={canManage}
            busy={busy}
            notice={notice}
            onEdit={() => onEdit(shown)}
            onSend={() => onSend(shown)}
            onOutcome={(o) => onOutcome(shown, o)}
            onMarkSent={() => void run(() => api.markProposalSent(shown.id), "Marked as sent. The client link is live; copy it to share.")}
            onRevise={() => void run(() => api.reviseProposal(shown.id), `Version ${shown.version + 1} started as a draft. Edit it, then send it.`)}
            onCopy={async () => {
              await navigator.clipboard.writeText(shown.link);
              setNotice({ tone: "info", text: "Client link copied" });
            }}
            onDelete={() => setDeleting(true)}
          />
        )}
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title={`Delete ${shown?.number ?? ""}?`}
          description="All its versions and their documents are deleted, and the client link stops working."
          confirmLabel="Delete"
          destructive
          onConfirm={async () => {
            if (!shown) return;
            await api.deleteProposal(shown.id);
            onClose();
            onChanged();
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

function Body({
  p,
  canManage,
  busy,
  notice,
  onEdit,
  onSend,
  onOutcome,
  onMarkSent,
  onRevise,
  onCopy,
  onDelete,
}: {
  p: ProposalDetail;
  canManage: boolean;
  busy: boolean;
  notice: { tone: "info" | "error"; text: string } | null;
  onEdit: () => void;
  onSend: () => void;
  onOutcome: (o: "accepted" | "declined") => void;
  onMarkSent: () => void;
  onRevise: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const latest = p.latest!;
  const draft = !latest.sentAt;
  const everSent = p.versions.some((v) => v.sentAt);
  const open = p.status === "sent" || p.status === "viewed";
  const closed = p.status === "accepted";

  // What happened, oldest first.
  const timeline = [
    ...p.versions
      .slice()
      .reverse()
      .flatMap((v) => [
        { at: v.createdAt, text: v.version === 1 ? `Created by ${v.createdBy?.name ?? "—"}` : `Version ${v.version} started by ${v.createdBy?.name ?? "—"}`, tone: "neutral" },
        ...(v.sentAt ? [{ at: v.sentAt, text: `Version ${v.version} sent · ${inr(v.total)}`, tone: "info" }] : []),
      ]),
    ...(p.firstViewedAt ? [{ at: p.firstViewedAt, text: `Opened by the client${p.viewCount > 1 ? ` (${p.viewCount} times, last ${fmtWhen(p.lastViewedAt!)})` : ""}`, tone: "blue" }] : []),
    ...(p.respondedAt && p.status === "accepted"
      ? [{ at: p.respondedAt, text: `Accepted${p.acceptedName ? ` by ${p.acceptedName}` : ""}${p.acceptedVersion ? ` (version ${p.acceptedVersion})` : ""}`, tone: "success" }]
      : []),
    ...(p.respondedAt && p.status === "declined" ? [{ at: p.respondedAt, text: `Declined${p.declineReason ? `: ${p.declineReason}` : ""}`, tone: "danger" }] : []),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex flex-wrap items-center gap-2">
          {p.number}
          {p.version > 1 && <span className="text-sm font-normal text-ink-muted">v{p.version}</span>}
          <StatusPill {...STATUS_META[p.status]} />
          {draft && everSent && <StatusPill tone="neutral" label={`v${p.version} not sent yet`} />}
        </SheetTitle>
        <SheetDescription>
          {p.title} · {p.company ?? "—"} · {inr(p.value)}
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-5 px-4 pb-8">
        {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" render={<Link href={`/dashboard/documents/${latest.documentId}`} />}>
            <FilePenLine /> {draft && canManage ? "Edit text" : "Open document"}
          </Button>
          {canManage && draft && (
            <Button size="sm" variant="outline" onClick={onEdit}>
              <Pencil /> Details & pricing
            </Button>
          )}
          {canManage && draft && !closed && (
            <>
              <Button size="sm" onClick={onSend} disabled={latest.unfilled.length > 0}>
                <Send /> Send to client
              </Button>
              <Button size="sm" variant="ghost" onClick={onMarkSent} disabled={busy || latest.unfilled.length > 0}>
                <SendHorizontal /> Mark as sent
              </Button>
            </>
          )}
          {canManage && !draft && open && (
            <Button size="sm" variant="outline" onClick={onSend}>
              <Send /> Send again
            </Button>
          )}
          {canManage && !draft && !closed && (
            <Button size="sm" variant="outline" onClick={onRevise} disabled={busy}>
              <GitBranchPlus /> Revise
            </Button>
          )}
          {everSent && (
            <>
              <Button size="sm" variant="ghost" onClick={onCopy}>
                <Copy /> Copy client link
              </Button>
              <Button size="sm" variant="ghost" render={<a href={`/p/${p.link.split("/p/")[1]}?preview=1`} target="_blank" rel="noreferrer" />}>
                <Eye /> Client view
              </Button>
              <Button size="sm" variant="ghost" render={<a href={api.publicProposalPdfUrl(p.link.split("/p/")[1])} />}>
                <Download /> PDF
              </Button>
            </>
          )}
        </div>

        {latest.unfilled.length > 0 && (
          <Banner tone="warning">
            Fill in before sending: {latest.unfilled.join(", ")} (open the text and use the “Fill in” panel).
          </Banner>
        )}
        {canManage && everSent && open && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm">
            <span className="text-ink-muted">Client answered another way?</span>
            <Button size="sm" variant="ghost" onClick={() => onOutcome("accepted")}>
              <CheckCircle2 /> Accepted
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onOutcome("declined")}>
              <XCircle /> Declined
            </Button>
          </div>
        )}
        {p.status === "declined" && p.deal && (
          <Banner tone="warning">
            Declined{p.declineReason ? `: ${p.declineReason}` : ""}. Revise it and send again, or mark the deal lost in the CRM.
          </Banner>
        )}
        {p.status === "accepted" && (
          <Banner tone="info" className="justify-between">
            <span>Accepted. The deal is won; start the project from the CRM if you haven’t yet.</span>
            <Button size="sm" variant="outline" className="bg-white" render={<Link href={`/dashboard/invoices?fromProposal=${p.id}`} />}>
              <Receipt /> Create invoice
            </Button>
          </Banner>
        )}

        <DetailGrid
          rows={[
            ["Client", p.client?.name ?? `${p.company ?? "—"} (prospect)`],
            ["Deal", p.deal ? `${p.deal.title} · ${p.deal.stage}` : "—"],
            ["Addressed to", [p.recipientName, p.recipientEmail].filter(Boolean).join(" · ") || "—"],
            ["Valid until", fmtDate(p.validUntil)],
            ["Template", p.template?.name ?? "—"],
            ["Owner", p.owner?.name ?? "—"],
          ]}
        />

        <section className="grid gap-2">
          <h3 className="text-sm font-medium">Pricing · version {latest.version}</h3>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-surface/70 text-xs text-ink-muted">
                <tr>
                  <th className="px-3 py-2 text-left font-normal">Item</th>
                  <th className="px-3 py-2 text-right font-normal">Qty</th>
                  <th className="px-3 py-2 text-right font-normal">Rate</th>
                  <th className="px-3 py-2 text-right font-normal">GST</th>
                  <th className="px-3 py-2 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {latest.lines.map((l, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2">
                      <p>{l.description}</p>
                      {l.details && <p className="text-xs text-ink-subtle">{l.details}</p>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {l.quantity}
                      {l.unit ? ` ${l.unit}` : ""}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {inr(l.rate)}
                      {l.discountPct ? <span className="block text-xs text-ink-subtle">−{l.discountPct}%</span> : null}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{l.gstRate}%</td>
                    <td className="px-3 py-2 text-right tabular-nums">{inr(l.taxable)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border">
                  <td colSpan={4} className="px-3 py-1 text-right text-ink-muted">Subtotal</td>
                  <td className="px-3 py-1 text-right tabular-nums">{inr(latest.subtotal)}</td>
                </tr>
                {latest.discountTotal > 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-1 text-right text-ink-muted">Discount</td>
                    <td className="px-3 py-1 text-right tabular-nums">− {inr(latest.discountTotal)}</td>
                  </tr>
                )}
                {latest.taxByRate.map((t) => (
                  <tr key={t.rate}>
                    <td colSpan={4} className="px-3 py-1 text-right text-ink-muted">GST @ {t.rate}%</td>
                    <td className="px-3 py-1 text-right tabular-nums">{inr(t.amount)}</td>
                  </tr>
                ))}
                <tr className="font-medium">
                  <td colSpan={4} className="px-3 py-1.5 text-right">Total</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{inr(latest.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section className="grid gap-2">
          <h3 className="text-sm font-medium">Timeline</h3>
          <ol className="relative grid gap-3 border-l border-border pl-4">
            {timeline.map((t, i) => (
              <li key={i} className="text-sm">
                <span
                  className={cn(
                    "absolute -left-[5px] mt-1.5 size-2.5 rounded-full",
                    t.tone === "success" ? "bg-[#7cc243]" : t.tone === "danger" ? "bg-red-500" : t.tone === "blue" ? "bg-brand-blue" : t.tone === "info" ? "bg-brand-purple" : "bg-ink-subtle",
                  )}
                  aria-hidden
                />
                <p>{t.text}</p>
                <p className="text-xs text-ink-subtle">{fmtWhen(t.at)}</p>
              </li>
            ))}
          </ol>
        </section>

        {p.versions.length > 1 && (
          <section className="grid gap-2">
            <h3 className="text-sm font-medium">Versions</h3>
            <ul className="divide-y divide-border rounded-xl border border-border text-sm">
              {p.versions.map((v) => (
                <li key={v.version} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span>
                    Version {v.version} · {inr(v.total)}
                    <span className="block text-xs text-ink-subtle">{v.sentAt ? `Sent ${fmtWhen(v.sentAt)}` : "Not sent"}</span>
                  </span>
                  <Button size="sm" variant="ghost" render={<Link href={`/dashboard/documents/${v.documentId}`} />}>
                    Open
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {canManage && p.status !== "accepted" && (
          <Button size="sm" variant="ghost" className="justify-self-start text-red-600" onClick={onDelete}>
            <Trash2 /> Delete proposal
          </Button>
        )}
      </div>
    </>
  );
}
