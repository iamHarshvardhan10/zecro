"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api";
import type { ClientDetail, ClientStatus, CrmMember } from "@/types/crm";

import { Banner } from "../inventory/shared";
import { CLIENT_STATUSES, SOURCES, errorMessage } from "./crmOptions";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  client: ClientDetail | null;
  members: CrmMember[];
  seesAll: boolean;
  onSaved: (c: ClientDetail, created: boolean) => void;
};

export function ClientDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">{props.open && <ClientForm {...props} />}</DialogContent>
    </Dialog>
  );
}

function ClientForm({ client, members, seesAll, onOpenChange, onSaved }: Props) {
  const [f, setF] = useState({
    name: client?.name ?? "",
    legalName: client?.legalName ?? "",
    industry: client?.industry ?? "",
    website: client?.website ?? "",
    email: client?.email ?? "",
    phone: client?.phone ?? "",
    gstin: client?.gstin ?? "",
    billingAddress: client?.billingAddress ?? "",
    city: client?.city ?? "",
    state: client?.state ?? "",
    country: client?.country ?? "India",
    source: client?.source ?? "",
    notes: client?.notes ?? "",
    ownerId: client?.owner?.id ?? "",
    contactName: "",
    contactDesignation: "",
    contactEmail: "",
    contactPhone: "",
  });
  const [status, setStatus] = useState<ClientStatus>(client?.status ?? "active");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const nul = (s: string) => s.trim() || null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return setErrors({ name: "Name is required" });
    setPending(true);
    setErrors({});
    setFormError(null);
    const data = {
      name: f.name.trim(),
      legalName: nul(f.legalName),
      industry: nul(f.industry),
      website: nul(f.website),
      email: nul(f.email),
      phone: nul(f.phone),
      gstin: nul(f.gstin),
      billingAddress: nul(f.billingAddress),
      city: nul(f.city),
      state: nul(f.state),
      country: nul(f.country),
      source: nul(f.source),
      notes: nul(f.notes),
      status,
      ...(seesAll ? { ownerId: f.ownerId || null } : {}),
    };
    try {
      const saved = client
        ? await api.updateClient(client.id, data)
        : await api.createClient({
            ...data,
            contact: f.contactName.trim()
              ? { name: f.contactName.trim(), designation: nul(f.contactDesignation), email: nul(f.contactEmail), phone: nul(f.contactPhone) }
              : null,
          });
      onSaved(saved, !client);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k.replace("contact.", "contact_"), v])));
      } else setFormError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <DialogHeader>
        <DialogTitle>{client ? `Edit ${client.name}` : "New client"}</DialogTitle>
        <DialogDescription>Clients usually come from won deals; add one here when the work comes without a deal.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="cl-name" label="Company / client name" error={errors.name}>
          <Input id="cl-name" value={f.name} maxLength={150} onChange={on("name")} autoFocus />
        </FormField>
        <FormField id="cl-legal" label="Legal name (for invoices)" hint="If different">
          <Input id="cl-legal" value={f.legalName} maxLength={200} onChange={on("legalName")} placeholder="Acme Studio Pvt Ltd" />
        </FormField>
        <FormField id="cl-industry" label="Industry">
          <Input id="cl-industry" value={f.industry} maxLength={80} onChange={on("industry")} />
        </FormField>
        <FormField id="cl-website" label="Website" error={errors.website}>
          <Input id="cl-website" value={f.website} onChange={on("website")} placeholder="acme.com" />
        </FormField>
        <FormField id="cl-email" label="General email" error={errors.email}>
          <Input id="cl-email" type="email" value={f.email} onChange={on("email")} placeholder="accounts@acme.com" />
        </FormField>
        <FormField id="cl-phone" label="Phone">
          <Input id="cl-phone" value={f.phone} maxLength={30} onChange={on("phone")} />
        </FormField>
        <FormField id="cl-gstin" label="GSTIN" error={errors.gstin}>
          <Input id="cl-gstin" value={f.gstin} maxLength={15} onChange={(e) => set("gstin")(e.target.value.toUpperCase())} />
        </FormField>
        <FormField id="cl-status" label="Status">
          <SelectField id="cl-status" value={status} onChange={setStatus} options={CLIENT_STATUSES} />
        </FormField>
        <FormField id="cl-addr" label="Billing address" className="sm:col-span-2">
          <Textarea id="cl-addr" rows={2} value={f.billingAddress} maxLength={500} onChange={on("billingAddress")} />
        </FormField>
        <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
          <FormField id="cl-city" label="City">
            <Input id="cl-city" value={f.city} maxLength={80} onChange={on("city")} />
          </FormField>
          <FormField id="cl-state" label="State">
            <Input id="cl-state" value={f.state} maxLength={80} onChange={on("state")} />
          </FormField>
          <FormField id="cl-country" label="Country">
            <Input id="cl-country" value={f.country} maxLength={80} onChange={on("country")} />
          </FormField>
        </div>
        <FormField id="cl-source" label="Source">
          <SelectField id="cl-source" value={f.source} onChange={set("source")} options={[{ value: "", label: "—" }, ...SOURCES.map((s) => ({ value: s, label: s }))]} />
        </FormField>
        {seesAll && (
          <FormField id="cl-owner" label="Account owner">
            <SelectField id="cl-owner" value={f.ownerId} onChange={set("ownerId")} placeholder="Me" options={[{ value: "", label: "Nobody" }, ...members.map((m) => ({ value: m.id, label: m.name }))]} />
          </FormField>
        )}
        <FormField id="cl-notes" label="Notes" className="sm:col-span-2">
          <Textarea id="cl-notes" rows={2} value={f.notes} maxLength={5000} onChange={on("notes")} />
        </FormField>
      </div>

      {!client && (
        <section className="grid gap-3 rounded-xl border border-border p-3">
          <h3 className="text-sm font-medium">Main contact (optional)</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="cl-cname" label="Name" error={errors["contact_name"]}>
              <Input id="cl-cname" value={f.contactName} maxLength={100} onChange={on("contactName")} />
            </FormField>
            <FormField id="cl-cdes" label="Designation">
              <Input id="cl-cdes" value={f.contactDesignation} maxLength={100} onChange={on("contactDesignation")} />
            </FormField>
            <FormField id="cl-cemail" label="Email" error={errors["contact_email"]}>
              <Input id="cl-cemail" type="email" value={f.contactEmail} onChange={on("contactEmail")} />
            </FormField>
            <FormField id="cl-cphone" label="Phone">
              <Input id="cl-cphone" value={f.contactPhone} maxLength={30} onChange={on("contactPhone")} />
            </FormField>
          </div>
        </section>
      )}

      {formError && <Banner tone="error">{formError}</Banner>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {client ? "Save client" : "Add client"}
        </Button>
      </DialogFooter>
    </form>
  );
}
