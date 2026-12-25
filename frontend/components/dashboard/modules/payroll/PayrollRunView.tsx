"use client";

import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Download,
  FilePen,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { RowActions } from "@/components/dashboard/common/RowActions";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PayrollRun, RunRow } from "@/types/payroll";

import { LOP_KIND_LABELS, days, errorMessage, inr, lastMonth, shiftMonth, slipStatus } from "./payrollOptions";

type Props = { canManage: boolean; onOpenTab: (tab: "salaries" | "settings") => void };
type Bulk = { label: string; done: number; total: number };
type Confirm = { kind: "regenerate" | "delete"; row: RunRow };

export function PayrollRunView({ canManage, onOpenTab }: Props) {
  const [period, setPeriod] = useState(lastMonth);
  const [run, setRun] = useState<PayrollRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState<Record<string, string>>({});
  const [bulk, setBulk] = useState<Bulk | null>(null);
  const [detail, setDetail] = useState<RunRow | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.payrollRun(period.year, period.month).then(
      (data) => {
        if (cancelled) return;
        setRun(data);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [period]);

  const changeMonth = (by: number) => {
    setRun(null);
    setNotice(null);
    setPeriod((p) => shiftMonth(p, by));
  };

  const replaceRow = (row: RunRow) =>
    setRun((r) => (r ? { ...r, rows: r.rows.map((x) => (x.member.id === row.member.id ? row : x)) } : r));

  const withBusy = async (userId: string, what: string, fn: () => Promise<void>) => {
    setBusy((b) => ({ ...b, [userId]: what }));
    try {
      await fn();
    } finally {
      setBusy((b) => {
        const next = { ...b };
        delete next[userId];
        return next;
      });
    }
  };

  const generate = (row: RunRow) =>
    withBusy(row.member.id, "generate", async () => {
      replaceRow(await api.generatePayslip(row.member.id, period.year, period.month));
    });

  /** Sends as it is; false when the email couldn't go out (e.g. SMTP not set up). */
  const send = async (row: RunRow): Promise<boolean> => {
    if (!row.payslip) return false;
    let delivered = false;
    await withBusy(row.member.id, "send", async () => {
      const result = await api.sendPayslip(row.payslip!.id);
      delivered = result.delivered;
      if (delivered) replaceRow({ ...row, payslip: { ...result.payslip, outdated: false } });
      else setNotice({ tone: "error", text: result.message });
    });
    return delivered;
  };

  const runOne = async (fn: () => Promise<unknown>) => {
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    }
  };

  const rows = run?.rows ?? [];
  const toGenerate = rows.filter((r) => r.preview && (!r.payslip || (r.payslip.outdated && r.payslip.status === "draft")));
  const toSend = rows.filter((r) => r.payslip?.status === "draft" && !r.payslip.outdated);

  const runBulk = async (label: string, targets: RunRow[], step: (row: RunRow) => Promise<boolean | void>) => {
    setNotice(null);
    setBulk({ label, done: 0, total: targets.length });
    let failed = 0;
    for (const [i, row] of targets.entries()) {
      try {
        if ((await step(row)) === false) {
          failed = targets.length - i;
          break; // emailing is down: stop instead of failing every slip
        }
      } catch (err) {
        failed++;
        setNotice({ tone: "error", text: `${row.member.name}: ${errorMessage(err)}` });
      }
      setBulk({ label, done: i + 1, total: targets.length });
    }
    setBulk(null);
    if (!failed) setNotice({ tone: "success", text: `${label}: ${targets.length} done.` });
  };

  const withSalary = rows.filter((r) => r.preview);
  const total = (pick: (r: RunRow) => number) => withSalary.reduce((s, r) => s + pick(r), 0);
  const sent = rows.filter((r) => r.payslip?.status === "sent").length;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => changeMonth(-1)}>
            <ChevronLeft />
          </Button>
          <p className="min-w-40 text-center text-lg text-ink">{run?.label ?? "…"}</p>
          <Button variant="outline" size="icon-sm" aria-label="Next month" onClick={() => changeMonth(1)}>
            <ChevronRight />
          </Button>
        </div>
        {canManage && run && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="rounded-full"
              disabled={!!bulk || !toGenerate.length || !run.template}
              onClick={() => void runBulk("Generate slips", toGenerate, (r) => generate(r))}
            >
              <Sparkles /> Generate {toGenerate.length || ""} slip{toGenerate.length === 1 ? "" : "s"}
            </Button>
            <Button
              className="rounded-full"
              disabled={!!bulk || !toSend.length}
              onClick={() => void runBulk("Send slips", toSend, send)}
            >
              <Send /> Send {toSend.length || ""} ready
            </Button>
          </div>
        )}
      </div>

      {run && !run.template && (
        <Banner tone="warning">
          Choose the salary slip design first: it is your organization’s own template, filled in for each employee.
          {canManage && (
            <Button size="sm" variant="outline" className="ml-2" onClick={() => onOpenTab("settings")}>
              Payroll settings
            </Button>
          )}
        </Banner>
      )}
      {bulk && (
        <Banner tone="info">
          <Loader2 className="size-4 animate-spin" /> {bulk.label}: {bulk.done} of {bulk.total}…
        </Banner>
      )}
      {notice && <Banner tone={notice.tone === "error" ? "error" : "success"}>{notice.text}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}

      {!run && !error ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : run ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Tile icon={Wallet} label="Gross pay" value={inr(total((r) => r.preview!.grossEarnings))} hint={`${withSalary.length} with a salary`} />
            <Tile icon={CircleAlert} label="Loss of pay" value={inr(total((r) => r.preview!.lopAmount))} hint={days(total((r) => r.preview!.lopDays))} />
            <Tile icon={Wallet} label="Net pay" value={inr(total((r) => r.preview!.netPay))} hint="after all deductions" />
            <Tile icon={Send} label="Slips sent" value={`${sent} / ${withSalary.length}`} hint={toSend.length ? `${toSend.length} ready to send` : "—"} />
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Gross</TableHead>
                  <TableHead className="text-right">Loss of pay</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Deductions</TableHead>
                  <TableHead className="text-right">Net pay</TableHead>
                  <TableHead>Slip</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <RunTableRow
                    key={row.member.id}
                    row={row}
                    canManage={canManage}
                    busy={busy[row.member.id] ?? (bulk ? "bulk" : undefined)}
                    hasTemplate={!!run.template}
                    onDetail={() => setDetail(row)}
                    onSetSalary={() => onOpenTab("salaries")}
                    onGenerate={() =>
                      row.payslip && (row.payslip.status === "sent" || !row.payslip.outdated)
                        ? setConfirm({ kind: "regenerate", row })
                        : void runOne(() => generate(row))
                    }
                    onSend={() => void runOne(() => send(row))}
                    onDelete={() => setConfirm({ kind: "delete", row })}
                    onDownload={(format) => void runOne(() => api.downloadPayslip(row.payslip!.id, format))}
                  />
                ))}
              </TableBody>
            </Table>
            {rows.length === 0 && <p className="p-6 text-center text-sm text-ink-muted">No active members.</p>}
          </div>
          <p className="text-xs text-ink-subtle">
            Figures update live from approved leave and attendance. A slip marked “Out of date” was generated before
            something changed: update it before sending.
          </p>
        </>
      ) : null}

      <LopDialog row={detail} onOpenChange={(open) => !open && setDetail(null)} />

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm?.kind === "delete" ? "Delete this salary slip?" : "Generate the slip again?"}
        description={
          confirm?.kind === "delete"
            ? `${confirm.row.member.name}’s slip for ${run?.label} and its document will be deleted.`
            : `${confirm?.row.member.name ?? ""}’s slip is rebuilt from the template with the latest figures. Edits made to it in the editor are replaced${
                confirm?.row.payslip?.status === "sent" ? ", and it has to be sent again" : ""
              }.`
        }
        confirmLabel={confirm?.kind === "delete" ? "Delete" : "Generate again"}
        destructive={confirm?.kind === "delete"}
        onConfirm={async () => {
          if (!confirm) return;
          if (confirm.kind === "delete") {
            await api.deletePayslip(confirm.row.payslip!.id);
            replaceRow({ ...confirm.row, payslip: null });
          } else {
            await generate(confirm.row);
          }
        }}
      />
    </div>
  );
}

function RunTableRow({
  row,
  canManage,
  busy,
  hasTemplate,
  onDetail,
  onSetSalary,
  onGenerate,
  onSend,
  onDelete,
  onDownload,
}: {
  row: RunRow;
  canManage: boolean;
  busy?: string;
  hasTemplate: boolean;
  onDetail: () => void;
  onSetSalary: () => void;
  onGenerate: () => void;
  onSend: () => void;
  onDelete: () => void;
  onDownload: (format: "pdf" | "docx") => void;
}) {
  const router = useRouter();
  const { member, preview, payslip } = row;
  const status = slipStatus(payslip);

  let primary: { label: string; icon: LucideIcon; onClick: () => void; disabled?: boolean } | null = null;
  if (canManage) {
    if (!preview) primary = { label: "Set salary", icon: Wallet, onClick: onSetSalary };
    else if (!payslip) primary = { label: "Generate", icon: Sparkles, onClick: onGenerate, disabled: !hasTemplate };
    else if (payslip.outdated) primary = { label: "Update", icon: RefreshCw, onClick: onGenerate, disabled: !hasTemplate };
    else primary = { label: payslip.status === "sent" ? "Resend" : "Send", icon: Send, onClick: onSend };
  }

  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          <UserAvatar name={member.name} />
          <div className="min-w-0">
            <p className="truncate font-medium">{member.name}</p>
            <p className="truncate text-xs text-ink-subtle">{member.designation ?? member.email}</p>
          </div>
        </div>
      </TableCell>
      <TableCell className="hidden text-right tabular-nums md:table-cell">{preview ? inr(preview.grossEarnings) : "—"}</TableCell>
      <TableCell className="text-right tabular-nums">
        {preview ? (
          <button
            type="button"
            onClick={onDetail}
            className={cn("rounded-md px-1.5 py-0.5 hover:bg-surface", preview.lopDays ? "text-orange-600" : "text-ink-muted")}
            title="See how it was counted"
          >
            {preview.lopDays ? `${days(preview.lopDays)} · ${inr(preview.lopAmount)}` : "None"}
          </button>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="hidden text-right tabular-nums lg:table-cell">{preview ? inr(preview.totalDeductions) : "—"}</TableCell>
      <TableCell className="text-right font-medium tabular-nums">{preview ? inr(preview.netPay) : <span className="text-xs text-ink-subtle">No salary set</span>}</TableCell>
      <TableCell>
        <StatusPill {...status} />
        {payslip?.sentAt && payslip.status === "sent" && (
          <p className="mt-0.5 text-[11px] text-ink-subtle">{formatDate(payslip.sentAt.slice(0, 10))}</p>
        )}
      </TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-1">
          {primary && (
            <Button
              size="sm"
              variant={primary.label === "Set salary" ? "outline" : "default"}
              disabled={!!busy || primary.disabled}
              onClick={primary.onClick}
            >
              {busy && busy !== "bulk" ? <Loader2 className="animate-spin" /> : <primary.icon />}
              {primary.label}
            </Button>
          )}
          {payslip && (
            <RowActions
              label={`More for ${member.name}`}
              actions={[
                ...(payslip.documentId
                  ? [
                      {
                        label: canManage ? "Edit slip" : "Open slip",
                        icon: FilePen,
                        onSelect: () => router.push(`/dashboard/documents/${payslip.documentId}`),
                      },
                    ]
                  : []),
                { label: "Download PDF", icon: Download, onSelect: () => onDownload("pdf") },
                { label: "Download Word", icon: Download, onSelect: () => onDownload("docx") },
                ...(canManage
                  ? [
                      { label: "Generate again", icon: RefreshCw, onSelect: onGenerate, disabled: !!busy || !hasTemplate },
                      { label: "Delete slip", icon: Trash2, destructive: true, onSelect: onDelete, disabled: !!busy },
                    ]
                  : []),
              ]}
            />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function LopDialog({ row, onOpenChange }: { row: RunRow | null; onOpenChange: (open: boolean) => void }) {
  const p = row?.preview;
  return (
    <Dialog open={!!row} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        {row && p && (
          <>
            <DialogHeader>
              <DialogTitle>{row.member.name}</DialogTitle>
              <DialogDescription>
                {days(p.lopDays)} of loss of pay × {inr(p.dayRate)} a day (gross ÷ 30) = {inr(p.lopAmount)}
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {(
                [
                  ["Working days", p.lop.workingDays],
                  ["Unpaid leave", p.lop.unpaidLeave],
                  ["Absent", p.lop.absent],
                  ["Short days", p.lop.shortDays],
                  ["Weekly offs and holidays (sandwich)", p.lop.sandwiched],
                  ["Before joining", p.lop.beforeJoining],
                  ["After leaving", p.lop.afterLeaving],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="rounded-lg bg-surface px-3 py-2">
                  <p className="text-xs text-ink-muted">{label}</p>
                  <p className="font-medium tabular-nums">{value}</p>
                </div>
              ))}
            </div>
            {p.lop.details.length > 0 ? (
              <ul className="grid gap-1 text-sm">
                {p.lop.details.map((d) => (
                  <li key={`${d.date}-${d.kind}`} className="flex justify-between gap-3 border-b border-border py-1.5 last:border-0">
                    <span>
                      {formatDate(d.date)} · {LOP_KIND_LABELS[d.kind]}
                    </span>
                    <span className="tabular-nums text-ink-muted">{days(d.days)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">No loss of pay this month.</p>
            )}
            <div className="grid gap-1 rounded-xl border border-border p-3 text-sm">
              <Line label="Gross earnings" value={inr(p.grossEarnings)} />
              {p.deductions.filter((d) => d.amount).map((d) => (
                <Line key={d.key} label={d.label} value={`− ${inr(d.amount)}`} />
              ))}
              {p.lopAmount > 0 && <Line label="Loss of pay" value={`− ${inr(p.lopAmount)}`} />}
              <Line label="Net pay" value={inr(p.netPay)} strong />
            </div>
            <p className="text-xs text-ink-subtle">
              Change which leave is paid, the weekly off, short-day hours or the sandwich rule in Payroll settings.
              Leave is approved on the <Link href="/dashboard/leaves" className="underline">Leaves</Link> page.
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <p className={cn("flex justify-between gap-3", strong && "border-t border-border pt-1.5 font-medium")}>
      <span className={strong ? "text-ink" : "text-ink-muted"}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </p>
  );
}

function Tile({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border bg-white p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{label}</p>
        <p className="truncate text-lg tabular-nums text-ink">{value}</p>
        <p className="truncate text-xs text-ink-subtle">{hint}</p>
      </div>
    </div>
  );
}

export function Banner({ tone, children }: { tone: "error" | "success" | "warning" | "info"; children: React.ReactNode }) {
  const tones = {
    error: "bg-red-50 text-red-700",
    success: "bg-brand-lime-soft text-[#55700a]",
    warning: "bg-amber-50 text-amber-800",
    info: "bg-brand-blue-soft text-[#2f5f9e]",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex flex-wrap items-center gap-2 rounded-xl px-4 py-2.5 text-sm", tones[tone])}>
      {children}
    </div>
  );
}
