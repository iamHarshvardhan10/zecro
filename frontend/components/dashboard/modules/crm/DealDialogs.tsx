"use client";

import { FolderPlus, Loader2, PartyPopper } from "lucide-react";
import { useEffect, useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { usePermission } from "@/hooks/useSession";
import { ApiError, api } from "@/lib/api";
import type { ClientRow, CrmMember, Deal, DealResult, DealStage } from "@/types/crm";

import { Banner } from "../inventory/shared";
import { ProjectDialog } from "../projects/ProjectDialog";
import { SOURCES, STAGES, STAGE_META, errorMessage, inr } from "./crmOptions";

const PROSPECT = "__prospect";

// ---------- New / edit deal ----------

type DealDialogProps = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  deal: Deal | null;
  /** Start a new deal for this client. */
  clientId?: string | null;
  defaultStage?: DealStage;
  clients: ClientRow[];
  members: CrmMember[];
  seesAll: boolean;
  onSaved: (r: DealResult, created: boolean) => void;
};

export function DealDialog(props: DealDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">{props.open && <DealForm {...props} />}</DialogContent>
    </Dialog>
  );
}

function DealForm({ deal, clientId: presetClient, defaultStage, clients, members, seesAll, onOpenChange, onSaved }: DealDialogProps) {
  const [title, setTitle] = useState(deal?.title ?? "");
  const [client, setClient] = useState(deal?.client?.id ?? presetClient ?? PROSPECT);
  const [company, setCompany] = useState(deal?.client ? "" : (deal?.company ?? ""));
  const [contact, setContact] = useState(deal?.contact ?? "");
  const [contactEmail, setContactEmail] = useState(deal?.contactEmail ?? "");
  const [contactPhone, setContactPhone] = useState(deal?.contactPhone ?? "");
  const [value, setValue] = useState(deal ? String(deal.value) : "");
  const [stage, setStage] = useState<DealStage>(deal?.stage ?? defaultStage ?? "new");
  const [probability, setProbability] = useState(String(deal?.probability ?? STAGE_META[defaultStage ?? "new"].probability));
  const [expectedClose, setExpectedClose] = useState(deal?.expectedClose ?? "");
  const [source, setSource] = useState(deal?.source ?? "");
  const [notes, setNotes] = useState(deal?.notes ?? "");
  const [ownerId, setOwnerId] = useState(deal?.owner?.id ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const prospect = client === PROSPECT;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = "Give the deal a name";
    if (prospect && !company.trim()) errs.company = "Enter the company, or choose an existing client";
    if (value.trim() && !Number.isFinite(Number(value))) errs.value = "Enter an amount";
    if (Object.keys(errs).length) return setErrors(errs);
    setPending(true);
    setErrors({});
    setFormError(null);
    const data = {
      title: title.trim(),
      clientId: prospect ? null : client,
      company: prospect ? company.trim() : null,
      contact: contact.trim() || null,
      contactEmail: contactEmail.trim() || null,
      contactPhone: contactPhone.trim() || null,
      value: Number(value) || 0,
      stage,
      probability: Number(probability),
      expectedClose: expectedClose || null,
      source: source || null,
      notes: notes.trim() || null,
      ...(seesAll ? { ownerId: ownerId || null } : {}),
    };
    try {
      onSaved(deal ? await api.updateDeal(deal.id, data) : await api.createDeal(data), !deal);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{deal ? `Edit ${deal.title}` : "New deal"}</DialogTitle>
        <DialogDescription>A piece of work you hope to win. When it’s won, the company becomes a client and you can start the project.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="dl-title" label="Deal" error={errors.title} className="sm:col-span-2">
          <Input id="dl-title" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Website redesign" autoFocus />
        </FormField>
        <FormField id="dl-client" label="Client" error={errors.clientId}>
          <SelectField
            id="dl-client"
            value={client}
            onChange={setClient}
            options={[{ value: PROSPECT, label: "New prospect (not a client yet)" }, ...clients.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </FormField>
        {prospect ? (
          <FormField id="dl-company" label="Prospect company" error={errors.company}>
            <Input id="dl-company" value={company} maxLength={150} onChange={(e) => setCompany(e.target.value)} placeholder="Becomes a client when won" />
          </FormField>
        ) : (
          <span />
        )}
        <FormField id="dl-contact" label="Contact person">
          <Input id="dl-contact" value={contact} maxLength={100} onChange={(e) => setContact(e.target.value)} />
        </FormField>
        <FormField id="dl-email" label="Contact email" error={errors.contactEmail}>
          <Input id="dl-email" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
        </FormField>
        <FormField id="dl-phone" label="Contact phone">
          <Input id="dl-phone" value={contactPhone} maxLength={30} onChange={(e) => setContactPhone(e.target.value)} />
        </FormField>
        <FormField id="dl-value" label="Value (₹)" error={errors.value}>
          <Input id="dl-value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" />
        </FormField>
        <FormField id="dl-stage" label="Stage">
          <SelectField
            id="dl-stage"
            value={stage}
            onChange={(s) => {
              setStage(s);
              setProbability(String(STAGE_META[s].probability));
            }}
            options={STAGES.map((s) => ({ value: s.value, label: s.label }))}
          />
        </FormField>
        <FormField id="dl-prob" label="Chance of winning (%)" error={errors.probability}>
          <Input id="dl-prob" inputMode="numeric" value={probability} onChange={(e) => setProbability(String(Math.min(100, Number(e.target.value.replace(/\D/g, "") || 0))))} />
        </FormField>
        <FormField id="dl-close" label="Expected to close" error={errors.expectedClose}>
          <Input id="dl-close" type="date" value={expectedClose} onChange={(e) => setExpectedClose(e.target.value)} />
        </FormField>
        <FormField id="dl-source" label="Source">
          <SelectField id="dl-source" value={source} onChange={setSource} placeholder="Where it came from" options={[{ value: "", label: "—" }, ...SOURCES.map((s) => ({ value: s, label: s }))]} />
        </FormField>
        {seesAll && (
          <FormField id="dl-owner" label="Owner" hint="Who is working this deal">
            <SelectField id="dl-owner" value={ownerId} onChange={setOwnerId} placeholder="Me" options={[{ value: "", label: "Nobody" }, ...members.map((m) => ({ value: m.id, label: m.name }))]} />
          </FormField>
        )}
        <FormField id="dl-notes" label="Notes" className="sm:col-span-2">
          <Textarea id="dl-notes" rows={3} value={notes} maxLength={5000} onChange={(e) => setNotes(e.target.value)} placeholder="Requirements, budget, decision makers…" />
        </FormField>
      </div>
      {formError && <Banner tone="error">{formError}</Banner>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {deal ? "Save deal" : "Add deal"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------- Lost ----------

export function LostDialog({ deal, onOpenChange, onDone }: { deal: Deal | null; onOpenChange: (o: boolean) => void; onDone: (r: DealResult) => void }) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const REASONS = ["Price too high", "Went with a competitor", "No budget", "No decision / went quiet", "Timing", "Not a fit"];
  return (
    <Dialog open={!!deal} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {deal && (
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setPending(true);
              setError(null);
              try {
                onDone(await api.updateDeal(deal.id, { stage: "lost", lostReason: reason.trim() || null }));
                setReason("");
                onOpenChange(false);
              } catch (err) {
                setError(errorMessage(err));
              } finally {
                setPending(false);
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>Mark {deal.title} as lost</DialogTitle>
              <DialogDescription>Knowing why helps you win the next one.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap gap-1.5">
              {REASONS.map((r) => (
                <button key={r} type="button" onClick={() => setReason(r)} className="rounded-lg bg-surface px-2 py-1 text-xs hover:bg-surface/60">
                  {r}
                </button>
              ))}
            </div>
            <Textarea rows={2} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" />
            {error && <Banner tone="error">{error}</Banner>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={pending}>
                Mark lost
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------- Won: offer the project ----------

/**
 * Shown after a deal is won: the company is now a client; offers to start the project from the deal
 * (needs projects.manage).
 */
export function WonDialog({ result, onOpenChange, onProjectCreated }: { result: DealResult | null; onOpenChange: (o: boolean) => void; onProjectCreated: () => void }) {
  const canCreateProject = usePermission("projects.view", "projects.manage");
  const [projectOpen, setProjectOpen] = useState(false);
  const [departments, setDepartments] = useState<string[]>([]);

  useEffect(() => {
    if (!result || !canCreateProject) return;
    let cancelled = false;
    api.projects().then((p) => !cancelled && setDepartments(p.departments), () => {});
    return () => {
      cancelled = true;
    };
  }, [result, canCreateProject]);

  const deal = result?.deal;
  return (
    <>
      <Dialog open={!!result && !projectOpen} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          {deal && (
            <div className="grid gap-4">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <PartyPopper className="size-5 text-[#55700a]" /> Deal won · {inr(deal.value)}
                </DialogTitle>
                <DialogDescription>
                  {result.clientCreated
                    ? `${deal.client?.name} is now a client, with ${deal.contact ? `${deal.contact} as the contact` : "the deal’s details"}.`
                    : `Won for ${deal.client?.name}.`}{" "}
                  {deal.projects.length
                    ? "It already has a project."
                    : canCreateProject
                      ? "Start the project now? It’s linked to the client and the deal, and the deal value becomes its budget."
                      : "Ask a manager to start the project for it."}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Later
                </Button>
                {canCreateProject && !deal.projects.length && (
                  <Button onClick={() => setProjectOpen(true)}>
                    <FolderPlus /> Start the project
                  </Button>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {deal && canCreateProject && (
        <ProjectDialog
          open={projectOpen}
          onOpenChange={(o) => {
            setProjectOpen(o);
            if (!o) onOpenChange(false);
          }}
          project={null}
          departments={departments}
          initial={{ name: deal.title, clientId: deal.client?.id ?? null, dealId: deal.id, description: deal.notes }}
          onSaved={() => onProjectCreated()}
          onDeleted={() => {}}
        />
      )}
    </>
  );
}
