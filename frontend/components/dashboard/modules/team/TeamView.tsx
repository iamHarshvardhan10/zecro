"use client";

import { Briefcase, List, Network, Search, UserRoundPen } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApiData } from "@/hooks/useApiData";
import { useLinkParam } from "@/hooks/useLinkParam";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { formatMonths } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TeamMember } from "@/types/team";

import { MemberSheet } from "./MemberSheet";

type View = "chart" | "list";

export function TeamView() {
  const { user } = useSession();
  const { data: members, error, reload } = useApiData(api.team);
  const [view, setView] = useState<View>("chart");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useLinkParam("member");

  const me = members?.find((m) => m.id === user.id);
  const profileIncomplete = !!me && (!me.designation || me.totalExperienceMonths === null);

  return (
    <>
      <PageHeader
        title="Team"
        description="Who's who, who reports to whom, and how long everyone has been doing it."
        actions={
          <>
            <div className="flex rounded-full bg-surface p-0.5" role="group" aria-label="View">
              {(
                [
                  { value: "chart", label: "Org chart", icon: Network },
                  { value: "list", label: "List", icon: List },
                ] as const
              ).map((option) => (
                <Button
                  key={option.value}
                  size="sm"
                  variant="ghost"
                  aria-pressed={view === option.value}
                  onClick={() => setView(option.value)}
                  className={cn("rounded-full", view === option.value && "bg-background shadow-xs")}
                >
                  <option.icon /> {option.label}
                </Button>
              ))}
            </div>
            <Link href="/dashboard/settings?tab=profile" className={cn(buttonVariants({ variant: "outline" }), "rounded-full")}>
              <UserRoundPen /> Edit my profile
            </Link>
          </>
        }
      />

      {profileIncomplete && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-brand-purple-soft px-4 py-3 text-sm text-ink">
          Your profile is missing your designation or experience.
          <Link href="/dashboard/settings?tab=profile" className="font-medium underline underline-offset-4">
            Complete it in Settings
          </Link>
        </p>
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      ) : !members ? (
        <Skeleton className="h-72 w-full rounded-2xl" />
      ) : view === "chart" ? (
        <SectionCard title="Organization chart" description={`${members.length} member${members.length === 1 ? "" : "s"}`}>
          <OrgChart members={members} currentUserId={user.id} onSelect={setSelectedId} />
        </SectionCard>
      ) : (
        <SectionCard
          title="All members"
          action={
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden />
              <Input
                aria-label="Search the team"
                placeholder="Search name, designation, skill…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-8 w-60 pl-8 text-sm"
              />
            </div>
          }
        >
          <MemberTable members={members} query={query} onSelect={setSelectedId} />
        </SectionCard>
      )}

      <MemberSheet
        memberId={selectedId}
        members={members ?? []}
        onClose={() => setSelectedId(null)}
        onSaved={reload}
      />
    </>
  );
}

// ---------- Org chart ----------

function OrgChart({
  members,
  currentUserId,
  onSelect,
}: {
  members: TeamMember[];
  currentUserId: string;
  onSelect: (id: string) => void;
}) {
  // Top level: no manager, or a manager who is no longer an active member.
  const { roots, reportsOf } = useMemo(() => {
    const ids = new Set(members.map((m) => m.id));
    const reportsOf = new Map<string, TeamMember[]>();
    const roots: TeamMember[] = [];
    for (const m of members) {
      if (m.reportsToId && ids.has(m.reportsToId)) {
        reportsOf.set(m.reportsToId, [...(reportsOf.get(m.reportsToId) ?? []), m]);
      } else roots.push(m);
    }
    // Owner first among top-level members, then A–Z (the list already comes sorted by name).
    roots.sort((a, b) => Number(b.role.isSystem) - Number(a.role.isSystem));
    return { roots, reportsOf };
  }, [members]);

  const renderNode = (member: TeamMember) => {
    const reports = reportsOf.get(member.id) ?? [];
    return (
      <li key={member.id}>
        <MemberNode member={member} isYou={member.id === currentUserId} reportCount={reports.length} onSelect={onSelect} />
        {reports.length > 0 && <ul>{reports.map(renderNode)}</ul>}
      </li>
    );
  };

  return (
    <div className="overflow-x-auto pb-2">
      <div className="org-tree mx-auto w-max min-w-full py-2">
        <ul>{roots.map(renderNode)}</ul>
      </div>
      {roots.length === members.length && members.length > 1 && (
        <p className="mt-4 text-center text-xs text-ink-subtle">
          No reporting lines yet. Open a member and set who they report to.
        </p>
      )}
    </div>
  );
}

function MemberNode({
  member,
  isYou,
  reportCount,
  onSelect,
}: {
  member: TeamMember;
  isYou: boolean;
  reportCount: number;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(member.id)}
      className={cn(
        "relative w-52 rounded-xl border border-border bg-background px-3 py-3 text-left shadow-xs transition hover:border-primary/60 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
        isYou && "border-primary/60 bg-brand-purple-soft/30",
      )}
    >
      <div className="flex items-center gap-2.5">
        <UserAvatar name={member.name} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">
            {member.name}
            {isYou && <span className="font-normal text-ink-subtle"> (you)</span>}
          </p>
          <p className="truncate text-xs text-ink-muted">{member.designation ?? member.role.name}</p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1">
        {member.department && (
          <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] text-ink-muted">{member.department}</span>
        )}
        {member.totalExperienceMonths !== null && (
          <span className="flex items-center gap-1 rounded-full bg-brand-blue-soft px-2 py-0.5 text-[10px] text-[#2f68c0]">
            <Briefcase className="size-2.5" aria-hidden />
            {formatMonths(member.totalExperienceMonths)} exp
          </span>
        )}
        {reportCount > 0 && (
          <span className="rounded-full bg-brand-lime-soft px-2 py-0.5 text-[10px] text-[#55700a]">
            {reportCount} report{reportCount === 1 ? "" : "s"}
          </span>
        )}
      </div>
    </button>
  );
}

// ---------- List ----------

function MemberTable({
  members,
  query,
  onSelect,
}: {
  members: TeamMember[];
  query: string;
  onSelect: (id: string) => void;
}) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const q = query.trim().toLowerCase();
  const rows = q
    ? members.filter((m) =>
        [m.name, m.email, m.designation, m.department, m.location, ...m.skills].some((v) => v?.toLowerCase().includes(q)),
      )
    : members;

  if (!rows.length) return <EmptyState title="No one matches your search" />;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Designation</TableHead>
          <TableHead>Department</TableHead>
          <TableHead>Reports to</TableHead>
          <TableHead>Experience</TableHead>
          <TableHead>At company</TableHead>
          <TableHead>Location</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((m) => (
          <TableRow key={m.id} className="cursor-pointer" onClick={() => onSelect(m.id)}>
            <TableCell>
              <button type="button" className="flex items-center gap-2 text-left" onClick={() => onSelect(m.id)}>
                <UserAvatar name={m.name} size="sm" />
                <span>
                  <span className="block text-sm text-ink">{m.name}</span>
                  <span className="block text-xs text-ink-subtle">{m.email}</span>
                </span>
              </button>
            </TableCell>
            <TableCell>{m.designation ?? <Dash />}</TableCell>
            <TableCell>{m.department ?? <Dash />}</TableCell>
            <TableCell>{(m.reportsToId && byId.get(m.reportsToId)?.name) ?? <Dash />}</TableCell>
            <TableCell>{m.totalExperienceMonths !== null ? formatMonths(m.totalExperienceMonths) : <Dash />}</TableCell>
            <TableCell>{m.monthsAtCompany !== null ? formatMonths(m.monthsAtCompany) : <Dash />}</TableCell>
            <TableCell>{m.location ?? <Dash />}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const Dash = () => <span className="text-ink-subtle">—</span>;
