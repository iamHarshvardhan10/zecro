"use client";

import {
  BadgeCheck,
  ClipboardList,
  Download,
  ExternalLink,
  FilePlus2,
  LogOut,
  Pencil,
  Trash2,
  Undo2,
  Upload,
  UserX,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { TemplateSummary } from "@/types/documents";
import type { EmployeeDetail, HrSettings, Ref } from "@/types/hr";
import type { AssetCondition } from "@/types/inventory";

import { Banner, DetailGrid } from "../inventory/shared";
import { ChecklistCard } from "./ChecklistCard";
import { CompleteExitDialog, ConfirmProbationDialog, EditRecordDialog, ExitDialog, LetterDialog, UploadDialog } from "./EmployeeDialogs";
import { EXIT_LABEL, FILE_CATEGORY_LABEL, LETTER_LABEL, STATUS_META, TYPE_LABEL, errorMessage, fileSize, fmtDate, tenure } from "./hrOptions";

type Props = {
  employeeId: string | null;
  members: Ref[];
  departments: string[];
  templates: TemplateSummary[];
  settings: HrSettings | null;
  canManage: boolean;
  onClose: () => void;
  /** The list should reload (something on the record changed). */
  onChanged: () => void;
};

type Dialog = "edit" | "confirm" | "exit" | "complete" | "letter" | "upload" | null;

export function EmployeeSheet({ employeeId, members, departments, templates, settings, canManage, onClose, onChanged }: Props) {
  const canTakeBack = usePermission("inventory.view", "inventory.manage");
  const [e, setE] = useState<EmployeeDetail | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [confirm, setConfirm] = useState<{ title: string; description: string; label: string; action: () => Promise<void> } | null>(null);

  useEffect(() => {
    if (!employeeId) return;
    let cancelled = false;
    api.hrEmployee(employeeId).then(
      (d) => {
        if (cancelled) return;
        setE(d);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [employeeId, version]);

  // A new employee opened: forget the last one's message.
  const [shownFor, setShownFor] = useState(employeeId);
  if (shownFor !== employeeId) {
    setShownFor(employeeId);
    setNotice(null);
  }

  const shown = e && e.id === employeeId ? e : null;
  const refresh = (msg?: string) => {
    setVersion((v) => v + 1);
    onChanged();
    if (msg) setNotice(msg);
  };
  const saved = (next: EmployeeDetail, msg: string) => {
    setE(next);
    onChanged();
    setNotice(msg);
  };
  const fail = (err: unknown) => setNotice(errorMessage(err));

  return (
    <Sheet open={!!employeeId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        {!shown ? (
          <div className="p-6">{error ? <Banner tone="error">{error}</Banner> : <Skeleton className="h-96 rounded-xl" />}</div>
        ) : (
          <>
            <SheetHeader>
              <div className="flex items-center gap-3">
                <UserAvatar name={shown.name} size="lg" />
                <div className="min-w-0">
                  <SheetTitle className="flex flex-wrap items-center gap-2">
                    {shown.name}
                    {shown.status ? <StatusPill {...STATUS_META[shown.status]} /> : <StatusPill tone="neutral" label="No record yet" />}
                    {shown.joiningSoon && <StatusPill tone="blue" label="Joining soon" />}
                    {!shown.isActive && <StatusPill tone="neutral" label="Login off" />}
                  </SheetTitle>
                  <SheetDescription>
                    {[shown.designation, shown.department, shown.employeeCode].filter(Boolean).join(" · ") || shown.email}
                  </SheetDescription>
                </div>
              </div>
            </SheetHeader>

            <div className="grid gap-6 px-4 pb-8">
              {notice && <Banner tone="info">{notice}</Banner>}

              {canManage && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setDialog("edit")}>
                    <Pencil /> Edit record
                  </Button>
                  {shown.status === "probation" && (
                    <Button size="sm" variant="outline" onClick={() => setDialog("confirm")}>
                      <BadgeCheck /> Confirm
                    </Button>
                  )}
                  {(!shown.status || shown.status === "probation" || shown.status === "confirmed") && (
                    <Button size="sm" variant="outline" onClick={() => setDialog("exit")}>
                      <LogOut /> Record exit
                    </Button>
                  )}
                  {shown.status === "notice_period" && (
                    <>
                      <Button size="sm" onClick={() => setDialog("complete")}>
                        <UserX /> Complete exit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setConfirm({
                            title: "Withdraw the exit?",
                            description: `${shown.name} stays on. The resignation, last working day and open offboarding checklist are removed.`,
                            label: "Withdraw",
                            action: async () => saved(await api.withdrawExit(shown.id), "Exit withdrawn"),
                          })
                        }
                      >
                        <Undo2 /> Withdraw exit
                      </Button>
                    </>
                  )}
                  {!shown.onboarding && shown.status !== "exited" && shown.status !== "notice_period" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={!shown.dateOfJoining}
                      title={shown.dateOfJoining ? undefined : "Set the joining date first"}
                      onClick={() => void api.startChecklist(shown.id, "onboarding").then(() => refresh("Onboarding checklist started"), fail)}
                    >
                      <ClipboardList /> Start onboarding
                    </Button>
                  )}
                </div>
              )}

              {shown.missing.length > 0 && (
                <Banner tone="warning">
                  Missing: {shown.missing.join(", ")}.
                  {canManage && (
                    <Button size="sm" variant="outline" className="bg-white" onClick={() => setDialog("edit")}>
                      Fill in
                    </Button>
                  )}
                </Banner>
              )}

              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Employment</h3>
                <DetailGrid
                  rows={[
                    ["Employee ID", shown.employeeCode ?? "—"],
                    ["Type", shown.employment.employmentType ? TYPE_LABEL[shown.employment.employmentType] : "—"],
                    ["Joined", shown.dateOfJoining ? `${fmtDate(shown.dateOfJoining)}${shown.profile.monthsAtCompany != null ? ` · ${tenure(shown.profile.monthsAtCompany)}` : ""}` : "—"],
                    ["Reports to", shown.manager?.name ?? "—"],
                    ["Probation ends", shown.employment.probationEndDate ? `${fmtDate(shown.employment.probationEndDate)}${shown.probationOverdue ? " (overdue)" : ""}` : "—"],
                    ["Confirmed on", fmtDate(shown.employment.confirmationDate)],
                    ["Notice period", `${shown.employment.noticePeriodDays ?? shown.defaults.noticePeriodDays} days`],
                    ...(shown.employment.lastWorkingDay
                      ? ([
                          ["Exit", `${shown.employment.exitType ? EXIT_LABEL[shown.employment.exitType] : "—"} · resigned ${fmtDate(shown.employment.resignationDate)}`],
                          ["Last working day", fmtDate(shown.employment.lastWorkingDay)],
                          ...(shown.employment.exitReason ? ([["Exit details", shown.employment.exitReason]] as [string, string][]) : []),
                          ...(shown.employment.rehireEligible != null ? ([["Eligible for rehire", shown.employment.rehireEligible ? "Yes" : "No"]] as [string, string][]) : []),
                        ] as [string, string][])
                      : []),
                    ["Work email", shown.email],
                    ["Phone", shown.profile.phone ?? "—"],
                    ["Date of birth", fmtDate(shown.profile.dateOfBirth)],
                    ["Emergency contact", [shown.profile.emergencyContactName, shown.profile.emergencyContactPhone].filter(Boolean).join(" · ") || "—"],
                  ]}
                />
              </section>

              {shown.private && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">Private details</h3>
                  <DetailGrid
                    rows={[
                      ["PAN", shown.private.pan ?? "—"],
                      ["Aadhaar", shown.private.aadhaarLast4 ? `•••• •••• ${shown.private.aadhaarLast4}` : "—"],
                      ["UAN / ESIC", [shown.private.uan, shown.private.esicNumber].filter(Boolean).join(" · ") || "—"],
                      ["Bank", [shown.private.bankName, shown.private.bankAccount, shown.private.ifscCode].filter(Boolean).join(" · ") || "—"],
                      ["Personal email", shown.private.personalEmail ?? "—"],
                      ["Blood group", shown.private.bloodGroup ?? "—"],
                      ["Current address", shown.private.currentAddress ?? "—"],
                      ["Permanent address", shown.private.permanentAddress ?? "—"],
                    ]}
                  />
                </section>
              )}

              {shown.checklists.length > 0 && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">Checklists</h3>
                  {shown.checklists.map((c) => (
                    <ChecklistCard
                      key={c.id}
                      checklist={c}
                      members={members}
                      canManage={canManage}
                      onChange={(next) => {
                        setE((cur) => (cur ? { ...cur, checklists: cur.checklists.map((x) => (x.id === next.id ? next : x)) } : cur));
                        onChanged();
                      }}
                      onDelete={() =>
                        setConfirm({
                          title: `Delete this ${c.kind} checklist?`,
                          description: "Its tasks and their progress are removed.",
                          label: "Delete",
                          action: async () => {
                            await api.deleteChecklist(c.id);
                            refresh("Checklist deleted");
                          },
                        })
                      }
                    />
                  ))}
                </section>
              )}

              <section className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">Letters</h3>
                  {canManage && (
                    <Button size="sm" variant="ghost" onClick={() => setDialog("letter")}>
                      <FilePlus2 /> Make a letter
                    </Button>
                  )}
                </div>
                {shown.letters.length === 0 ? (
                  <p className="text-xs text-ink-subtle">No letters yet. Offer, appointment, confirmation, relieving and experience letters are made from your templates.</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                    {shown.letters.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{LETTER_LABEL[l.kind]}</span>
                          <span className="block text-xs text-ink-subtle">
                            {new Date(l.createdAt).toLocaleDateString("en-IN")} · {l.createdBy ?? "—"} · {l.document.lastSentAt ? "emailed" : "draft"}
                          </span>
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <Button size="sm" variant="outline" render={<Link href={`/dashboard/documents/${l.document.id}`} />}>
                            <ExternalLink /> Open
                          </Button>
                          {canManage && (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Delete letter"
                              onClick={() =>
                                setConfirm({
                                  title: `Delete the ${LETTER_LABEL[l.kind].toLowerCase()}?`,
                                  description: "The document is deleted too.",
                                  label: "Delete",
                                  action: async () => {
                                    await api.deleteLetter(l.id);
                                    refresh("Letter deleted");
                                  },
                                })
                              }
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">Files</h3>
                  {canManage && (
                    <Button size="sm" variant="ghost" onClick={() => setDialog("upload")}>
                      <Upload /> Add files
                    </Button>
                  )}
                </div>
                {shown.files.length === 0 ? (
                  <p className="text-xs text-ink-subtle">ID proofs, certificates, signed letters…</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                    {shown.files.map((f) => (
                      <li key={f.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{f.name}</span>
                          <span className="block truncate text-xs text-ink-subtle">
                            {FILE_CATEGORY_LABEL[f.category]} · {fileSize(f.size)} · {new Date(f.createdAt).toLocaleDateString("en-IN")}
                            {f.note ? ` · ${f.note}` : ""}
                          </span>
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <Button size="icon-sm" variant="ghost" aria-label={`Download ${f.name}`} onClick={() => void api.downloadEmployeeFile(f.id, f.name).catch(fail)}>
                            <Download />
                          </Button>
                          {canManage && (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Delete ${f.name}`}
                              onClick={() =>
                                setConfirm({
                                  title: `Delete ${f.name}?`,
                                  description: "The file is removed for good.",
                                  label: "Delete",
                                  action: async () => {
                                    await api.deleteEmployeeFile(f.id);
                                    refresh("File deleted");
                                  },
                                })
                              }
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">Company equipment</h3>
                  {canTakeBack && (
                    <Link href="/dashboard/inventory?tab=assets" className="text-xs text-ink-muted hover:text-ink">
                      Assets →
                    </Link>
                  )}
                </div>
                {shown.assets.length === 0 ? (
                  <p className="text-xs text-ink-subtle">Nothing assigned. Give equipment from Inventory → Assets.</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                    {shown.assets.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{a.item}</span>
                          <span className="block text-xs text-ink-subtle">
                            {a.assetTag}
                            {a.serialNumber ? ` · ${a.serialNumber}` : ""}
                            {a.assignedAt ? ` · since ${new Date(a.assignedAt).toLocaleDateString("en-IN")}` : ""}
                          </span>
                        </span>
                        {canTakeBack && (shown.status === "notice_period" || shown.status === "exited") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setConfirm({
                                title: `Take back ${a.assetTag}?`,
                                description: `${a.item} is returned to stock as available, in its current condition. Record damage on the Assets tab instead if needed.`,
                                label: "Take back",
                                action: async () => {
                                  await api.returnAsset(a.id, { condition: a.condition as AssetCondition });
                                  refresh(`${a.assetTag} taken back`);
                                },
                              })
                            }
                          >
                            Take back
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <EditRecordDialog employee={dialog === "edit" ? shown : null} members={members} departments={departments} onOpenChange={(o) => !o && setDialog(null)} onDone={saved} />
            <ConfirmProbationDialog employee={dialog === "confirm" ? shown : null} onOpenChange={(o) => !o && setDialog(null)} onDone={saved} />
            <ExitDialog employee={dialog === "exit" ? shown : null} onOpenChange={(o) => !o && setDialog(null)} onDone={saved} />
            <CompleteExitDialog employee={dialog === "complete" ? shown : null} onOpenChange={(o) => !o && setDialog(null)} onDone={saved} />
            <LetterDialog
              employee={dialog === "letter" ? shown : null}
              templates={templates}
              defaults={settings?.letterTemplates ?? {}}
              onOpenChange={(o) => !o && setDialog(null)}
              onDone={(msg) => refresh(msg)}
            />
            <UploadDialog employee={dialog === "upload" ? shown : null} onOpenChange={(o) => !o && setDialog(null)} onDone={(msg) => refresh(msg)} />
            <ConfirmDialog
              open={!!confirm}
              onOpenChange={(o) => !o && setConfirm(null)}
              title={confirm?.title ?? ""}
              description={confirm?.description ?? ""}
              confirmLabel={confirm?.label ?? "OK"}
              destructive={confirm?.label === "Delete"}
              onConfirm={async () => confirm?.action()}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
