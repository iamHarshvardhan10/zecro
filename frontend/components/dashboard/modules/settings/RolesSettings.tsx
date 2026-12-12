"use client";

import { Loader2, Lock, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormError } from "@/components/auth/AuthShell";
import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useApiData } from "@/hooks/useApiData";
import { usePermission, useSession } from "@/hooks/useSession";
import { api, ApiError } from "@/lib/api";
import type { PermissionGroup, Role } from "@/types/auth";

export function RolesSettings() {
  const { user, permissions } = useSession();
  const canView = usePermission("members.view");
  const canManage = usePermission("roles.manage");
  const roles = useApiData(api.roles);
  const catalog = useApiData(api.permissionCatalog);
  const [editing, setEditing] = useState<Role | "new" | null>(null);

  const totalPermissions = catalog.data?.reduce((n, g) => n + g.permissions.length, 0);

  if (!canView) {
    return (
      <SectionCard title="Roles" description="What each role can do">
        <p className="text-sm text-ink-muted">You don&apos;t have access to roles.</p>
      </SectionCard>
    );
  }

  return (
    <SectionCard
      title="Roles & permissions"
      description="Create roles for your organization (e.g. Site Engineer, Accountant) and choose what each can do"
      action={
        canManage && (
          <Button size="sm" variant="outline" onClick={() => setEditing("new")} disabled={!catalog.data}>
            <Plus /> New role
          </Button>
        )
      }
    >
      <FormError message={roles.error ?? catalog.error} />
      {roles.loading && <Loader2 className="mx-auto my-6 size-5 animate-spin text-ink-muted" aria-label="Loading roles" />}
      <ul className="divide-y divide-border">
        {roles.data?.map((role) => {
          const editable =
            canManage && !role.isSystem && role.id !== user.role.id && role.permissions.every((p) => permissions.includes(p));
          return (
            <li key={role.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm text-ink">
                  {role.name}
                  {role.isSystem && <Lock className="size-3.5 text-ink-subtle" aria-label="Locked role" />}
                </p>
                <p className="truncate text-xs text-ink-muted">{role.description || "No description"}</p>
              </div>
              <span className="text-xs text-ink-muted">
                {role.isSystem ? "All" : role.permissions.length}
                {totalPermissions && !role.isSystem ? ` of ${totalPermissions}` : ""} permissions
              </span>
              <span className="w-24 text-right text-xs text-ink-muted">
                {role.memberCount} {role.memberCount === 1 ? "member" : "members"}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditing(role)}
                disabled={!catalog.data}
                aria-label={`${editable ? "Edit" : "View"} ${role.name}`}
              >
                {editable ? "Edit" : "View"}
              </Button>
            </li>
          );
        })}
      </ul>

      {editing && catalog.data && (
        <RoleEditor
          role={editing === "new" ? null : editing}
          groups={catalog.data}
          myPermissions={permissions}
          readOnly={
            editing !== "new" &&
            (!canManage ||
              editing.isSystem ||
              editing.id === user.role.id ||
              !editing.permissions.every((p) => permissions.includes(p)))
          }
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            roles.reload();
          }}
        />
      )}
    </SectionCard>
  );
}

function RoleEditor({
  role,
  groups,
  myPermissions,
  readOnly,
  onClose,
  onSaved,
}: {
  role: Role | null;
  groups: PermissionGroup[];
  myPermissions: string[];
  readOnly: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [selected, setSelected] = useState<Set<string>>(new Set(role?.permissions ?? []));
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // You can only grant what you have yourself (the server enforces this too).
  const canGrant = (key: string) => myPermissions.includes(key);

  const toggle = (key: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const toggleGroup = (group: PermissionGroup, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const p of group.permissions) {
        if (!canGrant(p.key)) continue;
        if (on) next.add(p.key);
        else next.delete(p.key);
      }
      return next;
    });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) return setNameError("Role name must be at least 2 characters");
    setSaving(true);
    setFormError(null);
    const data = { name: name.trim(), description: description.trim(), permissions: [...selected] };
    try {
      if (role) await api.updateRole(role.id, data);
      else await api.createRole(data);
      onSaved();
    } catch (err) {
      setSaving(false);
      if (err instanceof ApiError && err.fieldErrors.name) setNameError(err.fieldErrors.name);
      else setFormError(err instanceof Error ? err.message : "Could not save the role");
    }
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
            <DialogHeader>
              <DialogTitle>{role ? (readOnly ? role.name : `Edit ${role.name}`) : "New role"}</DialogTitle>
              <DialogDescription>
                {role?.isSystem
                  ? "The Owner role always has full access and can't be changed."
                  : readOnly
                    ? "You can view this role, but not change it."
                    : "Choose what people with this role can see and do."}
              </DialogDescription>
            </DialogHeader>
            <FormError message={formError} />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="role-name" label="Role name" error={nameError ?? undefined}>
                <Input
                  id="role-name"
                  autoFocus={!readOnly}
                  placeholder="e.g. Site Engineer"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameError(null);
                  }}
                  disabled={readOnly}
                  aria-invalid={!!nameError}
                />
              </FormField>
              <FormField id="role-description" label="Description">
                <Input
                  id="role-description"
                  placeholder="What this role is for"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={readOnly}
                />
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {groups.map((group) => {
                const grantable = group.permissions.filter((p) => canGrant(p.key));
                const allOn = grantable.length > 0 && grantable.every((p) => selected.has(p.key));
                return (
                  <fieldset key={group.module} className="rounded-xl p-3 ring-1 ring-border">
                    <legend className="sr-only">{group.label}</legend>
                    <label className="mb-2 flex items-center gap-2 text-sm font-medium text-ink">
                      <Checkbox
                        checked={role?.isSystem || allOn}
                        onCheckedChange={(on) => toggleGroup(group, on)}
                        disabled={readOnly || grantable.length === 0}
                        aria-label={`All ${group.label} permissions`}
                      />
                      {group.label}
                    </label>
                    <div className="grid gap-1.5 pl-6">
                      {group.permissions.map((p) => (
                        <label key={p.key} className="flex items-center gap-2 text-xs text-ink-muted">
                          <Checkbox
                            checked={role?.isSystem || selected.has(p.key)}
                            onCheckedChange={(on) => toggle(p.key, on)}
                            disabled={readOnly || !canGrant(p.key)}
                          />
                          {p.label}
                          {!readOnly && !canGrant(p.key) && <span className="text-ink-subtle">(you don&apos;t have this)</span>}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                );
              })}
            </div>

            <DialogFooter className="sm:justify-between">
              {role && !readOnly ? (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setConfirmDelete(true)}
                  disabled={saving || role.memberCount > 0}
                  title={role.memberCount > 0 ? "Move its members to another role first" : undefined}
                >
                  Delete role
                </Button>
              ) : (
                <span />
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
                  {readOnly ? "Close" : "Cancel"}
                </Button>
                {!readOnly && (
                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 className="animate-spin" aria-hidden />}
                    {role ? "Save changes" : "Create role"}
                  </Button>
                )}
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {role && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={`Delete the ${role.name} role?`}
          description="Pending invitations for this role will be cancelled. This can't be undone."
          confirmLabel="Delete role"
          destructive
          onConfirm={async () => {
            await api.deleteRole(role.id);
            onSaved();
          }}
        />
      )}
    </>
  );
}
