"use client";

import { FileText, FolderPlus, Globe, Receipt, Handshake, Mail, Pencil, Phone, Plus, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { PROJECT_STATUS } from "@/constants/dashboard/status";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { ClientDetail, Contact, CrmMember } from "@/types/crm";

import { Banner, DetailGrid } from "../inventory/shared";
import { ProjectDialog } from "../projects/ProjectDialog";
import { ActivityPanel } from "./ActivityPanel";
import { CLIENT_STATUS, STAGE_META, errorMessage, fmtDate, inr } from "./crmOptions";

type Props = {
  clientId: string | null;
  version: number;
  members: CrmMember[];
  canManage: boolean;
  onClose: () => void;
  onEdit: (c: ClientDetail) => void;
  onNewDeal: (clientId: string) => void;
  onOpenDeal: (id: string) => void;
  onChanged: () => void;
};

export function ClientSheet({ clientId, version, members, canManage, onClose, onEdit, onNewDeal, onOpenDeal, onChanged }: Props) {
  const canCreateProject = usePermission("projects.view", "projects.manage");
  const canProposal = usePermission("proposals.view", "proposals.manage");
  const canInvoices = usePermission("invoices.view");
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [projectOpen, setProjectOpen] = useState(false);
  const [departments, setDepartments] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    api.client(clientId).then(
      (c) => {
        if (cancelled) return;
        setClient(c);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [clientId, version, reload]);

  const c = client && client.id === clientId ? client : null;
  const refresh = (msg?: string) => {
    setReload((n) => n + 1);
    onChanged();
    if (msg) setNotice(msg);
  };

  const openProject = () => {
    api.projects().then((p) => setDepartments(p.departments), () => {});
    setProjectOpen(true);
  };

  return (
    <Sheet open={!!clientId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        {!c ? (
          <div className="p-6">{error ? <Banner tone="error">{error}</Banner> : <Skeleton className="h-96 rounded-xl" />}</div>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-2">
                {c.name} <StatusPill {...CLIENT_STATUS[c.status]} />
              </SheetTitle>
              <SheetDescription>
                {[c.industry, [c.city, c.state].filter(Boolean).join(", "), c.owner ? `Owner: ${c.owner.name}` : null].filter(Boolean).join(" · ") || "Client"}
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-6 px-4 pb-8">
              {notice && <Banner tone="info">{notice}</Banner>}
              <div className="flex flex-wrap gap-2">
                {canManage && (
                  <>
                    <Button size="sm" onClick={() => onNewDeal(c.id)}>
                      <Handshake /> New deal
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onEdit(c)}>
                      <Pencil /> Edit
                    </Button>
                  </>
                )}
                {canInvoices && (
                  <Button size="sm" variant="outline" render={<Link href={`/dashboard/invoices?tab=clients&client=${c.id}`} />}>
                    <Receipt /> Invoices & statement
                  </Button>
                )}
                {canProposal && (
                  <Button size="sm" variant="outline" render={<Link href={`/dashboard/proposals?new=1&client=${c.id}`} />}>
                    <FileText /> New proposal
                  </Button>
                )}
                {canCreateProject && (
                  <Button size="sm" variant="outline" onClick={openProject}>
                    <FolderPlus /> New project
                  </Button>
                )}
                {canManage && (
                  <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
                    <Trash2 /> Delete
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-sm">
                {[
                  ["Won", inr(c.stats.wonValue)],
                  ["In pipeline", inr(c.stats.openValue)],
                  ["Projects", String(c.projects.length)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-surface p-3">
                    <p className="text-xs text-ink-muted">{label}</p>
                    <p className="font-medium tabular-nums">{value}</p>
                  </div>
                ))}
              </div>

              <DetailGrid
                rows={[
                  ["Legal name", c.legalName ?? "—"],
                  ["GSTIN", c.gstin ?? "—"],
                  [
                    "Contact",
                    <span key="c" className="flex flex-wrap gap-x-3 gap-y-1">
                      {c.email && (
                        <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:underline">
                          <Mail className="size-3.5" /> {c.email}
                        </a>
                      )}
                      {c.phone && (
                        <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 hover:underline">
                          <Phone className="size-3.5" /> {c.phone}
                        </a>
                      )}
                      {c.website && (
                        <a href={c.website} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 hover:underline">
                          <Globe className="size-3.5" /> {c.website.replace(/^https?:\/\//, "")}
                        </a>
                      )}
                      {!c.email && !c.phone && !c.website && "—"}
                    </span>,
                  ],
                  ["Billing address", [c.billingAddress, [c.city, c.state].filter(Boolean).join(", "), c.country].filter(Boolean).join(", ") || "—"],
                  ["Source", c.source ?? "—"],
                  ["Client since", fmtDate(c.createdAt)],
                  ...(c.notes ? ([["Notes", c.notes]] as [string, string][]) : []),
                ]}
              />

              <Contacts client={c} canManage={canManage} onChanged={(next) => setClient(next)} />

              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Projects</h3>
                {c.projects.length === 0 ? (
                  <p className="text-xs text-ink-subtle">No projects yet.{canCreateProject ? " Start one with “New project”." : ""}</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                    {c.projects.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <Link href="/dashboard/projects" className="min-w-0 hover:underline">
                          <span className="block truncate font-medium">{p.name}</span>
                          <span className="block text-xs text-ink-subtle">
                            {p.progress}% · {p.lead ? `led by ${p.lead.name}` : "no lead"}
                            {p.dueDate ? ` · due ${fmtDate(p.dueDate)}` : ""}
                          </span>
                        </Link>
                        <StatusPill {...PROJECT_STATUS[p.status]} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Deals</h3>
                {c.deals.length === 0 ? (
                  <p className="text-xs text-ink-subtle">No deals yet.</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                    {c.deals.map((d) => (
                      <li key={d.id}>
                        <button type="button" onClick={() => onOpenDeal(d.id)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{d.title}</span>
                            <span className="block text-xs text-ink-subtle">
                              {inr(d.value)} · {d.owner?.name ?? "no owner"}
                              {d.closedAt ? ` · closed ${fmtDate(d.closedAt)}` : d.expectedClose ? ` · close by ${fmtDate(d.expectedClose)}` : ""}
                            </span>
                          </span>
                          <StatusPill tone={STAGE_META[d.stage].tone} label={STAGE_META[d.stage].label} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Activity</h3>
                <ActivityPanel activities={c.activities} target={{ clientId: c.id }} members={members} canManage={canManage} onChange={() => refresh()} />
              </section>
            </div>

            {canCreateProject && (
              <ProjectDialog
                open={projectOpen}
                onOpenChange={setProjectOpen}
                project={null}
                departments={departments}
                initial={{ clientId: c.id }}
                onSaved={(p) => refresh(`Project “${p.name}” created`)}
                onDeleted={() => {}}
              />
            )}
            <ConfirmDialog
              open={deleting}
              onOpenChange={setDeleting}
              title={`Delete ${c.name}?`}
              description="Contacts, deals and activity are deleted with it. A client with projects or invoices can’t be deleted; mark it inactive instead."
              confirmLabel="Delete"
              destructive
              onConfirm={async () => {
                await api.deleteClient(c.id);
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

function Contacts({ client, canManage, onChanged }: { client: ClientDetail; canManage: boolean; onChanged: (c: ClientDetail) => void }) {
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", designation: "", email: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<ClientDetail>) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await fn());
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const contactLine = (k: Contact) => [k.designation, k.email, k.phone].filter(Boolean).join(" · ");

  return (
    <section className="grid gap-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Contacts</h3>
        {canManage && !adding && (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <Plus /> Add contact
          </Button>
        )}
      </div>
      {client.contacts.length === 0 && !adding && <p className="text-xs text-ink-subtle">No contacts yet.</p>}
      {client.contacts.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border text-sm">
          {client.contacts.map((k) => (
            <li key={k.id} className="group flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-medium">
                  {k.name}
                  {k.isPrimary && <StatusPill tone="info" label="Main" />}
                </span>
                <span className="block truncate text-xs text-ink-subtle">{contactLine(k) || "—"}</span>
              </span>
              {canManage && (
                <span className="flex shrink-0 gap-1 opacity-60 group-hover:opacity-100">
                  {!k.isPrimary && (
                    <Button size="icon-sm" variant="ghost" aria-label={`Make ${k.name} the main contact`} disabled={busy} onClick={() => void run(() => api.updateContact(k.id, { isPrimary: true }))}>
                      <Star />
                    </Button>
                  )}
                  <Button size="icon-sm" variant="ghost" aria-label={`Remove ${k.name}`} disabled={busy} onClick={() => void run(() => api.deleteContact(k.id))}>
                    <Trash2 />
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <form
          className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!f.name.trim()) return setError("Enter the contact’s name");
            const ok = await run(() =>
              api.addContact(client.id, {
                name: f.name.trim(),
                designation: f.designation.trim() || null,
                email: f.email.trim() || null,
                phone: f.phone.trim() || null,
              }),
            );
            if (ok) {
              setF({ name: "", designation: "", email: "", phone: "" });
              setAdding(false);
            }
          }}
        >
          <Input aria-label="Name" placeholder="Name" value={f.name} maxLength={100} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} autoFocus />
          <Input aria-label="Designation" placeholder="Designation" value={f.designation} maxLength={100} onChange={(e) => setF((s) => ({ ...s, designation: e.target.value }))} />
          <Input aria-label="Email" type="email" placeholder="Email" value={f.email} onChange={(e) => setF((s) => ({ ...s, email: e.target.value }))} />
          <Input aria-label="Phone" placeholder="Phone" value={f.phone} maxLength={30} onChange={(e) => setF((s) => ({ ...s, phone: e.target.value }))} />
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={busy}>
              Add contact
            </Button>
          </div>
        </form>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </section>
  );
}
