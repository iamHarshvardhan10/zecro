"use client";

import { Check, Copy, Loader2, MailPlus, RotateCw, Trash2, UserCheck, UserMinus, UserPlus, UserX } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import { FormError } from "@/components/auth/AuthShell";
import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FormField } from "@/components/dashboard/common/FormField";
import { RowActions, type RowAction } from "@/components/dashboard/common/RowActions";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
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
import { formatTimestamp } from "@/lib/format";
import type { Invitation, InvitationSendResult, Member, Role } from "@/types/auth";

type Confirm = { title: string; description: string; confirmLabel: string; destructive?: boolean; run: () => Promise<void> };

export function TeamSettings() {
  const { user: me, permissions } = useSession();
  const canView = usePermission("members.view");
  const canInvite = usePermission("members.invite");
  const canManage = usePermission("members.manage");

  if (!canView) {
    return (
      <SectionCard title="Team" description="Members of your organization">
        <EmptyState title="You don't have access to the member list" description="Ask an admin if you need to manage the team." />
      </SectionCard>
    );
  }
  return <TeamManager meId={me.id} permissions={permissions} canInvite={canInvite} canManage={canManage} />;
}

function TeamManager({
  meId,
  permissions,
  canInvite,
  canManage,
}: {
  meId: string;
  permissions: string[];
  canInvite: boolean;
  canManage: boolean;
}) {
  const members = useApiData(api.members);
  const invitations = useApiData(api.invitations);
  const roles = useApiData(api.roles);
  const org = useApiData(api.organization);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [sentLink, setSentLink] = useState<InvitationSendResult | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Roles the current user may hand out: never Owner, and only roles within their own permissions.
  const grantableRoles = useMemo(
    () => (roles.data ?? []).filter((r) => !r.isSystem && r.permissions.every((p) => permissions.includes(p))),
    [roles.data, permissions],
  );
  const canActOn = (m: Member) => {
    if (m.id === meId || m.role.isSystem) return false;
    const role = roles.data?.find((r) => r.id === m.role.id);
    return !!role && role.permissions.every((p) => permissions.includes(p));
  };

  const refreshCounts = () => {
    invitations.reload();
    org.reload();
  };

  const changeRole = async (member: Member, roleId: string) => {
    setActionError(null);
    try {
      const updated = await api.updateMember(member.id, { roleId });
      members.setData((list) => list?.map((m) => (m.id === updated.id ? updated : m)) ?? null);
      roles.reload(); // member counts
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not change role");
    }
  };

  const memberActions = (member: Member): RowAction[] => [
    member.isActive
      ? {
          label: "Deactivate",
          icon: UserX,
          onSelect: () =>
            setConfirm({
              title: `Deactivate ${member.name}?`,
              description: "They will be logged out and can't sign in until reactivated. Their work stays in place.",
              confirmLabel: "Deactivate",
              destructive: true,
              run: async () => {
                const updated = await api.updateMember(member.id, { isActive: false });
                members.setData((list) => list?.map((m) => (m.id === updated.id ? updated : m)) ?? null);
                org.reload();
              },
            }),
        }
      : {
          label: "Reactivate",
          icon: UserCheck,
          onSelect: async () => {
            setActionError(null);
            try {
              const updated = await api.updateMember(member.id, { isActive: true });
              members.setData((list) => list?.map((m) => (m.id === updated.id ? updated : m)) ?? null);
              org.reload();
            } catch (err) {
              setActionError(err instanceof Error ? err.message : "Could not reactivate");
            }
          },
        },
    {
      label: "Remove from organization",
      icon: UserMinus,
      destructive: true,
      onSelect: () =>
        setConfirm({
          title: `Remove ${member.name}?`,
          description: "Their account is deleted. Records they created stay, but are no longer linked to them. This can't be undone.",
          confirmLabel: "Remove",
          destructive: true,
          run: async () => {
            await api.removeMember(member.id);
            members.setData((list) => list?.filter((m) => m.id !== member.id) ?? null);
            roles.reload();
            org.reload();
          },
        }),
    },
  ];

  const invitationActions = (inv: Invitation): RowAction[] => [
    {
      label: inv.status === "expired" ? "Send a new link" : "Resend",
      icon: RotateCw,
      onSelect: async () => {
        setActionError(null);
        try {
          const result = await api.resendInvitation(inv.id);
          setSentLink(result);
          refreshCounts();
        } catch (err) {
          setActionError(err instanceof Error ? err.message : "Could not resend");
        }
      },
    },
    {
      label: "Revoke",
      icon: Trash2,
      destructive: true,
      onSelect: () =>
        setConfirm({
          title: "Revoke invitation?",
          description: `The link sent to ${inv.email} will stop working.`,
          confirmLabel: "Revoke",
          destructive: true,
          run: async () => {
            await api.revokeInvitation(inv.id);
            refreshCounts();
          },
        }),
    },
  ];

  const usage = org.data?.usage;
  const seatsFull = usage?.maxMembers != null && usage.used >= usage.maxMembers;
  const roleOptions = grantableRoles.map((r) => ({ value: r.id, label: r.name }));

  return (
    <div className="grid gap-6">
      {actionError && <FormError message={actionError} />}

      <SectionCard
        title="Members"
        description={
          usage
            ? usage.maxMembers == null
              ? `${usage.used} seats used (unlimited on your plan)`
              : `${usage.used} of ${usage.maxMembers} seats used, including pending invitations`
            : "People in your organization"
        }
        action={
          canInvite && (
            <Button size="sm" variant="outline" onClick={() => setInviteOpen(true)} disabled={!roles.data}>
              <UserPlus /> Invite
            </Button>
          )
        }
      >
        {members.error && <FormError message={members.error} />}
        {members.loading && <Loader2 className="mx-auto my-6 size-5 animate-spin text-ink-muted" aria-label="Loading members" />}
        <ul className="divide-y divide-border">
          {members.data?.map((member) => {
            const editable = canManage && canActOn(member);
            const options =
              editable && !roleOptions.some((o) => o.value === member.role.id)
                ? [{ value: member.role.id, label: member.role.name }, ...roleOptions]
                : roleOptions;
            return (
              <li key={member.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <UserAvatar name={member.name} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm text-ink">
                    {member.name}
                    {member.id === meId && <span className="text-xs text-ink-subtle">(you)</span>}
                    {!member.isActive && <StatusPill label="Deactivated" tone="neutral" />}
                  </p>
                  <p className="truncate text-xs text-ink-muted">{member.email}</p>
                </div>
                {editable ? (
                  <SelectField
                    aria-label={`Role for ${member.name}`}
                    value={member.role.id}
                    onChange={(roleId) => changeRole(member, roleId)}
                    options={options}
                    className="w-40"
                  />
                ) : (
                  <span className="w-40 text-right text-sm text-ink-muted">{member.role.name}</span>
                )}
                <div className="w-7">
                  {editable && <RowActions actions={memberActions(member)} label={`Actions for ${member.name}`} />}
                </div>
              </li>
            );
          })}
        </ul>
      </SectionCard>

      {(invitations.data?.length ?? 0) > 0 && (
        <SectionCard title="Pending invitations" description="People who haven't accepted yet">
          <ul className="divide-y divide-border">
            {invitations.data!.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <span className="grid size-8 place-items-center rounded-full bg-surface text-ink-muted">
                  <MailPlus className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink">{inv.email}</p>
                  <p className="text-xs text-ink-muted">
                    {inv.role.name}
                    {inv.invitedBy && ` · invited by ${inv.invitedBy.name}`}
                    {inv.status === "pending" && ` · expires ${formatTimestamp(inv.expiresAt)}`}
                  </p>
                </div>
                {inv.status === "expired" ? (
                  <StatusPill label="Expired" tone="danger" />
                ) : (
                  <StatusPill label="Pending" tone="warning" />
                )}
                <div className="w-7">
                  {canInvite && <RowActions actions={invitationActions(inv)} label={`Actions for ${inv.email}`} />}
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {inviteOpen && (
        <InviteDialog
          roles={grantableRoles}
          seatsFull={seatsFull}
          onClose={() => setInviteOpen(false)}
          onSent={(result) => {
            setInviteOpen(false);
            setSentLink(result);
            refreshCounts();
          }}
        />
      )}

      {sentLink && <InviteSentDialog result={sentLink} onClose={() => setSentLink(null)} />}

      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setConfirm(null)}
          title={confirm.title}
          description={confirm.description}
          confirmLabel={confirm.confirmLabel}
          destructive={confirm.destructive}
          onConfirm={confirm.run}
        />
      )}
    </div>
  );
}

function InviteDialog({
  roles,
  seatsFull,
  onClose,
  onSent,
}: {
  roles: Role[];
  seatsFull: boolean;
  onClose: () => void;
  onSent: (result: InvitationSendResult) => void;
}) {
  const defaultRole = roles.find((r) => r.name === "Employee") ?? roles[0];
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState(defaultRole?.id ?? "");
  const [errors, setErrors] = useState<{ email?: string; roleId?: string }>({});
  const [formError, setFormError] = useState<string | null>(
    seatsFull ? "All seats on your plan are in use. Upgrade your plan or remove someone to invite more people." : null,
  );
  const [sending, setSending] = useState(false);
  const selectedRole = roles.find((r) => r.id === roleId);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErrors({ email: "Enter a valid email address" });
    if (!roleId) return setErrors({ roleId: "Select a role" });
    setSending(true);
    setFormError(null);
    try {
      onSent(await api.invite(email.trim(), roleId));
    } catch (err) {
      setSending(false);
      if (err instanceof ApiError && (err.fieldErrors.email || err.fieldErrors.roleId)) setErrors(err.fieldErrors);
      else setFormError(err instanceof Error ? err.message : "Could not send the invitation");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>Invite a member</DialogTitle>
            <DialogDescription>They&apos;ll get an email with a link to join your organization.</DialogDescription>
          </DialogHeader>
          <FormError message={formError} />
          {roles.length === 0 ? (
            <p className="text-sm text-ink-muted">There are no roles you can assign. Create a role in the Roles tab first.</p>
          ) : (
            <>
              <FormField id="invite-email" label="Email" error={errors.email}>
                <Input
                  id="invite-email"
                  type="email"
                  autoFocus
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrors({});
                  }}
                  aria-invalid={!!errors.email}
                />
              </FormField>
              <FormField id="invite-role" label="Role" error={errors.roleId} hint={selectedRole?.description ?? undefined}>
                <SelectField
                  id="invite-role"
                  value={roleId}
                  onChange={setRoleId}
                  options={roles.map((r) => ({ value: r.id, label: r.name }))}
                />
              </FormField>
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={sending}>
              Cancel
            </Button>
            <Button type="submit" disabled={sending || roles.length === 0 || seatsFull}>
              {sending && <Loader2 className="animate-spin" aria-hidden />}
              Send invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Confirms the invite; if the email couldn't be sent, shows the link to share manually. */
function InviteSentDialog({ result, onClose }: { result: InvitationSendResult; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!result.inviteUrl) return;
    await navigator.clipboard.writeText(result.inviteUrl);
    setCopied(true);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{result.emailSent ? "Invitation sent" : "Invitation created"}</DialogTitle>
          <DialogDescription>
            {result.emailSent
              ? `We emailed an invitation to ${result.invitation.email}. The link is valid until ${formatTimestamp(result.invitation.expiresAt)}.`
              : `We couldn't email ${result.invitation.email} (email isn't set up yet). Share this link with them instead. It works once and expires on ${formatTimestamp(result.invitation.expiresAt)}.`}
          </DialogDescription>
        </DialogHeader>
        {result.inviteUrl && (
          <div className="flex gap-2">
            <Input readOnly value={result.inviteUrl} aria-label="Invitation link" onFocus={(e) => e.target.select()} />
            <Button variant="outline" onClick={copy} aria-label="Copy invitation link">
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
