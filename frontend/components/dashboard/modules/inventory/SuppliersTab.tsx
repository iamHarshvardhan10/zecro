"use client";

import { Archive, ArchiveRestore, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FormField } from "@/components/dashboard/common/FormField";
import { RowActions } from "@/components/dashboard/common/RowActions";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { ApiError, api } from "@/lib/api";
import type { Supplier } from "@/types/inventory";

import { errorMessage, inr } from "./inventoryOptions";
import { Banner } from "./shared";

export function SuppliersTab({ canManage }: { canManage: boolean }) {
  const { data, error, reload } = useApiData(api.suppliers);
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);
  const [deleting, setDeleting] = useState<Supplier | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-72 rounded-2xl" />;
  const rows = data.filter((s) => showArchived || !s.archived);
  const done = (text: string) => {
    reload();
    setNotice({ tone: "success", text });
  };

  const columns: Column<Supplier>[] = [
    {
      id: "name",
      header: "Supplier",
      sortKey: "name",
      cell: (s) => (
        <div>
          <p className="flex items-center gap-2 font-medium">
            {s.name} {s.archived && <StatusPill tone="neutral" label="Archived" />}
          </p>
          <p className="text-xs text-ink-subtle">{s.contactName ?? "—"}</p>
        </div>
      ),
    },
    {
      id: "contact",
      header: "Contact",
      cell: (s) => (
        <div className="text-sm">
          <p>{s.email ?? "—"}</p>
          {s.phone && <p className="text-xs text-ink-subtle">{s.phone}</p>}
        </div>
      ),
      className: "hidden md:table-cell",
    },
    { id: "gstin", header: "GSTIN", sortKey: "gstin", cell: (s) => s.gstin ?? "—", className: "hidden lg:table-cell" },
    { id: "terms", header: "Terms", cell: (s) => s.paymentTerms ?? "—", className: "hidden xl:table-cell" },
    { id: "items", header: "Items", sortKey: "itemCount", align: "right", cell: (s) => s.itemCount ?? 0 },
    {
      id: "ordered",
      header: "Ordered",
      sortKey: "orderedTotal",
      align: "right",
      cell: (s) => (
        <div>
          <p className="tabular-nums">{inr(s.orderedTotal ?? 0)}</p>
          <p className="text-xs text-ink-subtle">{s.orderCount ?? 0} POs</p>
        </div>
      ),
    },
    {
      id: "actions",
      header: "",
      align: "right",
      cell: (s) =>
        canManage && (
          <RowActions
            label={`Actions for ${s.name}`}
            actions={[
              { label: "Edit", icon: Pencil, onSelect: () => setEditing(s) },
              {
                label: s.archived ? "Restore" : "Archive",
                icon: s.archived ? ArchiveRestore : Archive,
                onSelect: () =>
                  void api.updateSupplier(s.id, { name: s.name, archived: !s.archived }).then(
                    () => done(`${s.name} ${s.archived ? "restored" : "archived"}`),
                    (err) => setNotice({ tone: "error", text: errorMessage(err) }),
                  ),
              },
              { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setDeleting(s) },
            ]}
          />
        ),
    },
  ];

  return (
    <div className="grid gap-4">
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-ink-muted">
          <Switch checked={showArchived} onCheckedChange={setShowArchived} /> Show archived
        </label>
        {canManage && (
          <Button size="sm" className="rounded-full" onClick={() => setEditing("new")}>
            <Plus /> Add supplier
          </Button>
        )}
      </div>
      <DataTable data={rows} columns={columns} getRowId={(s) => s.id} searchKeys={["name", "contactName", "email", "gstin"]} searchPlaceholder="Search suppliers…" pageSize={20} emptyTitle="No suppliers yet" />

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          {editing !== null && (
            <SupplierForm
              supplier={editing === "new" ? null : editing}
              onCancel={() => setEditing(null)}
              onSaved={(s) => {
                setEditing(null);
                done(`${s.name} saved`);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? ""}?`}
        description="A supplier with purchase orders can’t be deleted; archive it instead so it stops appearing in lists."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await api.deleteSupplier(deleting.id);
          done(`${deleting.name} deleted`);
        }}
      />
    </div>
  );
}

function SupplierForm({ supplier, onCancel, onSaved }: { supplier: Supplier | null; onCancel: () => void; onSaved: (s: Supplier) => void }) {
  const [f, setF] = useState({
    name: supplier?.name ?? "",
    contactName: supplier?.contactName ?? "",
    email: supplier?.email ?? "",
    phone: supplier?.phone ?? "",
    gstin: supplier?.gstin ?? "",
    address: supplier?.address ?? "",
    paymentTerms: supplier?.paymentTerms ?? "",
    notes: supplier?.notes ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return setErrors({ name: "Name is required" });
    setPending(true);
    setErrors({});
    setFormError(null);
    const data = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null])) as Record<string, string | null>;
    try {
      const body = { ...data, name: f.name.trim() };
      onSaved(supplier ? await api.updateSupplier(supplier.id, body) : await api.createSupplier(body));
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{supplier ? `Edit ${supplier.name}` : "Add supplier"}</DialogTitle>
        <DialogDescription>Shown on purchase orders. The email is where POs are sent.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="sp-name" label="Company name" error={errors.name} className="sm:col-span-2">
          <Input id="sp-name" value={f.name} maxLength={120} onChange={set("name")} />
        </FormField>
        <FormField id="sp-contact" label="Contact person" error={errors.contactName}>
          <Input id="sp-contact" value={f.contactName} maxLength={100} onChange={set("contactName")} />
        </FormField>
        <FormField id="sp-phone" label="Phone" error={errors.phone}>
          <Input id="sp-phone" value={f.phone} maxLength={40} onChange={set("phone")} />
        </FormField>
        <FormField id="sp-email" label="Email" error={errors.email}>
          <Input id="sp-email" type="email" value={f.email} onChange={set("email")} />
        </FormField>
        <FormField id="sp-gstin" label="GSTIN" error={errors.gstin}>
          <Input id="sp-gstin" value={f.gstin} maxLength={15} onChange={(e) => setF((s) => ({ ...s, gstin: e.target.value.toUpperCase() }))} />
        </FormField>
        <FormField id="sp-address" label="Address" error={errors.address} className="sm:col-span-2">
          <Textarea id="sp-address" rows={2} value={f.address} maxLength={500} onChange={set("address")} />
        </FormField>
        <FormField id="sp-terms" label="Payment terms" hint="e.g. Net 30, advance">
          <Input id="sp-terms" value={f.paymentTerms} maxLength={80} onChange={set("paymentTerms")} />
        </FormField>
        <FormField id="sp-notes" label="Notes">
          <Input id="sp-notes" value={f.notes} maxLength={2000} onChange={set("notes")} />
        </FormField>
      </div>
      {formError && <Banner tone="error">{formError}</Banner>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
