"use client";

import { Check, Link2, Loader2, Lock, Mail, MapPin, Phone } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermission } from "@/hooks/useSession";
import { api, ApiError } from "@/lib/api";
import { formatDate, formatMonths } from "@/lib/format";
import type { TeamMember, TeamMemberAdminInput, TeamMemberDetail } from "@/types/team";

const TOP_LEVEL = "none";

type MemberSheetProps = {
  memberId: string | null;
  members: TeamMember[];
  onClose: () => void;
  onSaved: () => void;
};

export function MemberSheet({ memberId, members, onClose, onSaved }: MemberSheetProps) {
  return (
    <Sheet open={!!memberId} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        {/* key: a different member starts with fresh state */}
        {memberId && <MemberDetails key={memberId} memberId={memberId} members={members} onSaved={onSaved} />}
      </SheetContent>
    </Sheet>
  );
}

function MemberDetails({ memberId, members, onSaved }: { memberId: string; members: TeamMember[]; onSaved: () => void }) {
  const canManage = usePermission("members.manage");
  const [member, setMember] = useState<TeamMemberDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.teamMember(memberId).then(
      (m) => !cancelled && setMember(m),
      (err) => !cancelled && setError(err instanceof Error ? err.message : "Could not load this member"),
    );
    return () => {
      cancelled = true;
    };
  }, [memberId]);

  if (error) {
    return (
      <p role="alert" className="m-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
        {error}
      </p>
    );
  }
  if (!member) {
    return (
      <div className="grid gap-3 p-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const manager = members.find((m) => m.id === member.reportsToId);
  const reports = members.filter((m) => m.reportsToId === member.id);

  return (
    <>
      <SheetHeader className="border-b border-border">
        <div className="flex items-center gap-3">
          <UserAvatar name={member.name} size="lg" />
          <div className="min-w-0">
            <SheetTitle className="truncate">{member.name}</SheetTitle>
            <SheetDescription className="truncate">
              {[member.designation, member.department].filter(Boolean).join(" · ") || member.role.name}
            </SheetDescription>
          </div>
        </div>
      </SheetHeader>

      <div className="grid gap-6 p-4">
        <Section title="Work">
          <Row label="Role" value={member.role.name} />
          <Row label="Reports to" value={manager?.name} />
          <Row label="Total experience" value={member.totalExperienceMonths !== null ? formatMonths(member.totalExperienceMonths) : null} />
          <Row
            label="Joined"
            value={
              member.dateOfJoining
                ? `${formatDate(member.dateOfJoining)}${member.monthsAtCompany !== null ? ` (${formatMonths(member.monthsAtCompany)})` : ""}`
                : null
            }
          />
          {reports.length > 0 && <Row label="Direct reports" value={reports.map((r) => r.name).join(", ")} />}
        </Section>

        <Section title="Contact">
          <IconLine icon={Mail}>
            <a href={`mailto:${member.email}`} className="hover:underline">
              {member.email}
            </a>
          </IconLine>
          {member.phone && (
            <IconLine icon={Phone}>
              <a href={`tel:${member.phone}`} className="hover:underline">
                {member.phone}
              </a>
            </IconLine>
          )}
          {member.location && <IconLine icon={MapPin}>{member.location}</IconLine>}
          {member.linkedinUrl && (
            <IconLine icon={Link2}>
              <a href={member.linkedinUrl} target="_blank" rel="noreferrer noopener" className="truncate hover:underline">
                LinkedIn profile
              </a>
            </IconLine>
          )}
        </Section>

        {member.bio && (
          <Section title="About">
            <p className="text-sm whitespace-pre-wrap text-ink">{member.bio}</p>
          </Section>
        )}

        {member.skills.length > 0 && (
          <Section title="Skills">
            <div className="flex flex-wrap gap-1.5">
              {member.skills.map((skill) => (
                <span key={skill} className="rounded-full bg-surface px-2.5 py-1 text-xs text-ink">
                  {skill}
                </span>
              ))}
            </div>
          </Section>
        )}

        {member.canSeePrivate && (
          <Section title="Personal" note={<><Lock className="size-3" aria-hidden /> Only visible to them and admins</>}>
            <Row label="Date of birth" value={member.dateOfBirth ? formatDate(member.dateOfBirth) : null} />
            <Row
              label="Emergency contact"
              value={[member.emergencyContactName, member.emergencyContactPhone].filter(Boolean).join(" · ") || null}
            />
          </Section>
        )}

        {canManage && (
          <AdminForm
            member={member}
            members={members}
            onSaved={(updated) => {
              setMember(updated);
              onSaved();
            }}
          />
        )}
      </div>
    </>
  );
}

/** Admins set designation, department, joining date and the reporting line. */
function AdminForm({
  member,
  members,
  onSaved,
}: {
  member: TeamMemberDetail;
  members: TeamMember[];
  onSaved: (m: TeamMemberDetail) => void;
}) {
  const [values, setValues] = useState<TeamMemberAdminInput>({
    designation: member.designation ?? "",
    department: member.department ?? "",
    dateOfJoining: member.dateOfJoining ?? "",
    reportsToId: member.reportsToId,
  });
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Can't report to themselves or to anyone below them (that would be a loop).
  const below = new Set<string>([member.id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const m of members) {
      if (m.reportsToId && below.has(m.reportsToId) && !below.has(m.id)) {
        below.add(m.id);
        grew = true;
      }
    }
  }
  const managerOptions = members.filter((m) => !below.has(m.id));

  const update = <K extends keyof TeamMemberAdminInput>(key: K, value: TeamMemberAdminInput[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      onSaved(await api.updateTeamMember(member.id, values));
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setFieldErrors(err.fieldErrors);
      else setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 rounded-xl border border-border p-4">
      <div>
        <p className="text-sm font-medium text-ink">Position in the team</p>
        <p className="text-xs text-ink-subtle">Visible to admins only. Members fill in the rest themselves.</p>
      </div>
      <FormField id="admin-reports-to" label="Reports to" error={fieldErrors.reportsToId}>
        <SelectField
          id="admin-reports-to"
          value={values.reportsToId ?? TOP_LEVEL}
          onChange={(v) => update("reportsToId", v === TOP_LEVEL ? null : v)}
          options={[
            { value: TOP_LEVEL, label: "No one (top of the chart)" },
            ...managerOptions.map((m) => ({ value: m.id, label: m.designation ? `${m.name} · ${m.designation}` : m.name })),
          ]}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="admin-designation" label="Designation" error={fieldErrors.designation}>
          <Input
            id="admin-designation"
            placeholder="e.g. Senior Designer"
            value={values.designation}
            onChange={(e) => update("designation", e.target.value)}
          />
        </FormField>
        <FormField id="admin-department" label="Department" error={fieldErrors.department}>
          <Input
            id="admin-department"
            placeholder="e.g. Design"
            value={values.department}
            onChange={(e) => update("department", e.target.value)}
          />
        </FormField>
      </div>
      <FormField id="admin-joined" label="Date of joining" error={fieldErrors.dateOfJoining}>
        <Input id="admin-joined" type="date" value={values.dateOfJoining} onChange={(e) => update("dateOfJoining", e.target.value)} />
      </FormField>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" className="rounded-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />} Save
        </Button>
        {saved && (
          <span role="status" className="flex items-center gap-1 text-xs text-[#55700a]">
            <Check className="size-3.5" aria-hidden /> Saved
          </span>
        )}
      </div>
    </form>
  );
}

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-medium tracking-wide text-ink-subtle uppercase">{title}</h3>
        {note && <span className="flex items-center gap-1 text-[10px] text-ink-subtle">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className="text-right text-ink">{value || <span className="text-ink-subtle">Not added</span>}</span>
    </div>
  );
}

function IconLine({ icon: Icon, children }: { icon: typeof Mail; children: ReactNode }) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm text-ink">
      <Icon className="size-4 shrink-0 text-ink-subtle" aria-hidden />
      {children}
    </p>
  );
}
