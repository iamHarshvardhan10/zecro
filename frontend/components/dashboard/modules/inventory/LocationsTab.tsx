"use client";

import { Archive, ArchiveRestore, Loader2, MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FormField } from "@/components/dashboard/common/FormField";
import { RowActions } from "@/components/dashboard/common/RowActions";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useApiData } from "@/hooks/useApiData";
import { ApiError, api } from "@/lib/api";
import type { Location } from "@/types/inventory";

import { errorMessage, inr } from "./inventoryOptions";
import { Banner } from "./shared";

export function LocationsTab({ canManage }: { canManage: boolean }) {
  const { data, error, reload } = useApiData(api.inventoryLocations);
  const [editing, setEditing] = useState<Location | "new" | null>(null);
  const [deleting, setDeleting] = useState<Location | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-60 rounded-2xl" />;
  const done = (text: string) => {
    reload();
    setNotice({ tone: "success", text });
  };
  const fail = (err: unknown) => setNotice({ tone: "error", text: errorMessage(err) });

  return (
    <div className="grid gap-4">
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">Warehouses, offices and stores where you keep stock and assets. The default is pre-filled in forms.</p>
        {canManage && (
          <Button size="sm" className="rounded-full" onClick={() => setEditing("new")}>
            <Plus /> Add location
          </Button>
        )}
      </div>
      {data.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState icon={MapPin} title="No locations yet" description="Add at least one place you keep things, e.g. “Head office” or “Main warehouse”." />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((l) => (
            <div key={l.id} className={`grid gap-3 rounded-2xl border border-border bg-white p-4 ${l.archived ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {l.name}
                    {l.code && <span className="text-xs font-normal text-ink-subtle">{l.code}</span>}
                    {l.isDefault && <StatusPill tone="info" label="Default" />}
                    {l.archived && <StatusPill tone="neutral" label="Archived" />}
                  </p>
                  {l.address && <p className="mt-1 whitespace-pre-line text-xs text-ink-muted">{l.address}</p>}
                </div>
                {canManage && (
                  <RowActions
                    label={`Actions for ${l.name}`}
                    actions={[
                      { label: "Edit", icon: Pencil, onSelect: () => setEditing(l) },
                      ...(!l.isDefault && !l.archived
                        ? [{ label: "Make default", icon: Star, onSelect: () => void api.updateLocation(l.id, { isDefault: true }).then(() => done(`${l.name} is now the default`), fail) }]
                        : []),
                      {
                        label: l.archived ? "Restore" : "Archive",
                        icon: l.archived ? ArchiveRestore : Archive,
                        disabled: l.isDefault,
                        onSelect: () => void api.updateLocation(l.id, { archived: !l.archived }).then(() => done(`${l.name} ${l.archived ? "restored" : "archived"}`), fail),
                      },
                      { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setDeleting(l) },
                    ]}
                  />
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {[
                  ["Items", String(l.itemCount ?? 0)],
                  ["Stock value", inr(l.stockValue ?? 0)],
                  ["Assets", String(l.assetCount ?? 0)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-surface px-2 py-1.5">
                    <p className="text-ink-muted">{label}</p>
                    <p className="text-sm text-ink tabular-nums">{value}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          {editing !== null && (
            <LocationForm
              location={editing === "new" ? null : editing}
              onCancel={() => setEditing(null)}
              onSaved={(l) => {
                setEditing(null);
                done(`${l.name} saved`);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? ""}?`}
        description="Only a location that never held stock, assets or purchase orders can be deleted. Otherwise archive it."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await api.deleteLocation(deleting.id);
          done(`${deleting.name} deleted`);
        }}
      />
    </div>
  );
}

function LocationForm({ location, onCancel, onSaved }: { location: Location | null; onCancel: () => void; onSaved: (l: Location) => void }) {
  const [name, setName] = useState(location?.name ?? "");
  const [code, setCode] = useState(location?.code ?? "");
  const [address, setAddress] = useState(location?.address ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErrors({ name: "Name is required" });
    setPending(true);
    setErrors({});
    setFormError(null);
    const data = { name: name.trim(), code: code.trim() || null, address: address.trim() || null };
    try {
      onSaved(location ? await api.updateLocation(location.id, data) : await api.createLocation(data));
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{location ? `Edit ${location.name}` : "Add location"}</DialogTitle>
        <DialogDescription>The address is printed on purchase orders as the delivery address.</DialogDescription>
      </DialogHeader>
      <FormField id="loc-name" label="Name" error={errors.name}>
        <Input id="loc-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. Main warehouse" />
      </FormField>
      <FormField id="loc-code" label="Short code (optional)" error={errors.code}>
        <Input id="loc-code" value={code} maxLength={20} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="BLR-WH" />
      </FormField>
      <FormField id="loc-address" label="Address" error={errors.address}>
        <Textarea id="loc-address" rows={3} value={address} maxLength={500} onChange={(e) => setAddress(e.target.value)} />
      </FormField>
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
