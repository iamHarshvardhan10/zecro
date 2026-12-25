"use client";

import { CalendarCheck, CalendarClock, CalendarDays, CalendarPlus, Hourglass, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { LeaveRequest, LeaveRequestStatus, MemberAllowance, MyLeaves } from "@/types/leaves";

import { ApplyLeaveDialog } from "./ApplyLeaveDialog";
import { HolidaysTab } from "./HolidaysTab";
import { LeaveAllowances } from "./LeaveAllowances";
import { LeaveRequestList } from "./LeaveRequestList";
import { LEAVE_STATUS_META, formatDays } from "./leaveOptions";

type Tab = "mine" | "team" | "allowances" | "holidays";
type StatusFilter = LeaveRequestStatus | "all";

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

type LoadedYear = { mine: MyLeaves; team: LeaveRequest[] | null; allowances: MemberAllowance[] | null };

/** Everything the current user can see for a year: their own leave, plus the team's if allowed. */
async function fetchYear(year: number): Promise<LoadedYear> {
  const mine = await api.myLeaves(year);
  if (!mine.canView) return { mine, team: null, allowances: null };
  const [team, allowances] = await Promise.all([api.leaveRequests(year), api.leaveAllowances(year)]);
  return { mine, team, allowances };
}

export function LeavesView() {
  const { user } = useSession();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [tab, setTab] = useState<Tab>("mine");
  const [mine, setMine] = useState<MyLeaves | null>(null);
  const [team, setTeam] = useState<LeaveRequest[] | null>(null);
  const [allowances, setAllowances] = useState<MemberAllowance[] | null>(null);
  const [status, setStatus] = useState<StatusFilter>("pending");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const canView = mine?.canView ?? false;

  const apply = useCallback((data: LoadedYear) => {
    setMine(data.mine);
    setTeam(data.team);
    setAllowances(data.allowances);
  }, []);

  /** Reloads everything for the year (after applying, reviewing, cancelling or saving). */
  const load = useCallback(
    () => fetchYear(year).then(apply, (err) => setError(errorMessage(err))),
    [year, apply],
  );

  useEffect(() => {
    let cancelled = false;
    fetchYear(year).then(
      (data) => !cancelled && apply(data),
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [year, apply]);

  const changeYear = (next: number) => {
    setYear(next);
    setMine(null);
    setTeam(null);
    setAllowances(null);
    setError(null);
    setNotice(null);
  };

  const pendingCount = team?.filter((r) => r.status === "pending").length ?? 0;
  const teamVisible = useMemo(
    () => (status === "all" ? team ?? [] : (team ?? []).filter((r) => r.status === status)),
    [team, status],
  );

  const balance = mine?.balance;
  const blockedReason = !balance
    ? null
    : !balance.isSet
      ? `HR hasn't set your leave allowance for ${year} yet, so you can't apply for leave.`
      : balance.available <= 0
        ? `You have no leave left for ${year}${balance.pending ? " (the rest is waiting for approval)" : ""}.`
        : null;

  const afterChange = () => {
    setError(null);
    load();
  };

  return (
    <>
      <PageHeader
        title="Leaves"
        description="Apply for full or half days off. Requests are emailed to HR, managers and the owner; approved days come off your yearly leave."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canView && (
              <Button variant="outline" className="rounded-full" onClick={() => setTab("allowances")}>
                <SlidersHorizontal /> {mine?.canManage ? "Set leave allowances" : "Leave allowances"}
              </Button>
            )}
            <SelectField
              aria-label="Year"
              className="w-28"
              value={String(year)}
              onChange={(v) => changeYear(Number(v))}
              options={[thisYear - 1, thisYear, thisYear + 1].map((y) => ({ value: String(y), label: String(y) }))}
            />
            <Button className="rounded-full" disabled={!balance || !!blockedReason} onClick={() => setApplying(true)}>
              <CalendarPlus /> Apply for leave
            </Button>
          </div>
        }
      />

      {balance ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label={`Leave in ${year}`}
            value={balance.isSet ? formatDays(balance.total) : "Not set"}
            hint={balance.isSet ? "set by HR" : "ask HR to set it"}
            icon={CalendarDays}
            accent="purple"
          />
          <StatCard label="Used" value={formatDays(balance.approved)} hint="approved" icon={CalendarCheck} accent="blue" />
          <StatCard label="Pending" value={formatDays(balance.pending)} hint="awaiting approval" icon={Hourglass} accent="lime" />
          <StatCard label="Available" value={formatDays(balance.available)} hint="you can still apply for" icon={CalendarClock} accent="purple" />
        </div>
      ) : (
        !error && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
        )
      )}

      {blockedReason && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">{blockedReason}</p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}

      {mine && (
        <FilterTabs<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "mine", label: "My leaves" },
            ...(canView
              ? ([
                  { value: "team", label: pendingCount ? `Team requests (${pendingCount})` : "Team requests" },
                  { value: "allowances", label: "Allowances" },
                ] as const)
              : []),
            { value: "holidays", label: "Holidays" },
          ]}
        />
      )}

      {tab === "holidays" ? (
        <HolidaysTab
          key={year}
          year={year}
          onChanged={(message) => {
            setNotice(message);
            afterChange();
          }}
        />
      ) : tab === "mine" || !canView ? (
        <SectionCard title="My leaves" description={`Your requests in ${year}`}>
          {mine ? (
            <LeaveRequestList
              requests={mine.requests}
              emptyText={`You haven't applied for leave in ${year}.`}
              onChanged={afterChange}
              onError={setError}
            />
          ) : (
            <Skeleton className="h-24 w-full" />
          )}
        </SectionCard>
      ) : tab === "team" ? (
        <SectionCard
          title="Team requests"
          description={mine?.canApprove ? "Approve or reject leave; the employee is emailed the decision" : "Everyone's leave"}
          action={
            <SelectField<StatusFilter>
              aria-label="Filter by status"
              className="h-8 w-36"
              value={status}
              onChange={setStatus}
              options={[
                { value: "all", label: "All" },
                ...(Object.keys(LEAVE_STATUS_META) as LeaveRequestStatus[]).map((s) => ({
                  value: s,
                  label: LEAVE_STATUS_META[s].label,
                })),
              ]}
            />
          }
        >
          {team ? (
            <LeaveRequestList
              requests={teamVisible}
              showMember
              emptyText={status === "pending" ? "No requests are waiting for approval." : "No requests here."}
              onChanged={afterChange}
              onError={setError}
            />
          ) : (
            <Skeleton className="h-24 w-full" />
          )}
        </SectionCard>
      ) : (
        <SectionCard title="Leave allowances" description={`Days of leave per member in ${year}`}>
          {allowances ? (
            <LeaveAllowances
              year={year}
              members={allowances}
              canEdit={mine?.canManage ?? false}
              onSaved={(userId, saved) => {
                setAllowances((list) => list?.map((m) => (m.member.id === userId ? { ...m, balance: saved } : m)) ?? list);
                // If it was your own allowance, your balance cards change too.
                if (userId === user.id) load();
              }}
            />
          ) : (
            <Skeleton className="h-24 w-full" />
          )}
        </SectionCard>
      )}

      {balance && (
        <ApplyLeaveDialog
          open={applying}
          onOpenChange={setApplying}
          balance={balance}
          weeklyOff={mine?.weeklyOff ?? "sat_sun"}
          holidays={mine?.holidays ?? []}
          onApplied={(result) => {
            setNotice(
              result.emailed
                ? `Leave request sent. ${result.emailed} approver${result.emailed === 1 ? " was" : "s were"} emailed.`
                : "Leave request saved. No approver could be emailed. Let HR or your manager know.",
            );
            afterChange();
          }}
        />
      )}
    </>
  );
}
