"use client";

import { Download } from "lucide-react";
import { useMemo, useState } from "react";

import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { useLinkParam } from "@/hooks/useLinkParam";
import { api } from "@/lib/api";
import type { EmployeeSummary } from "@/types/hr";

import { Banner } from "../inventory/shared";
import { EmployeeSheet } from "./EmployeeSheet";
import { STATUS_META, TYPE_LABEL, fmtDate } from "./hrOptions";

const load = () =>
  Promise.all([
    api.hrEmployees(),
    api.hrSettings(),
    api.documentTemplates().catch(() => []), // needs documents.view; letters then need it too
  ]);

type Filter = "current" | "probation" | "notice" | "joining" | "incomplete" | "left";
type Row = EmployeeSummary & { managerName: string; statusRank: number; checklist: string };

const FILTERS: Record<Filter, (e: EmployeeSummary) => boolean> = {
  current: (e) => e.isActive && e.status !== "exited",
  probation: (e) => e.isActive && e.status === "probation",
  notice: (e) => e.status === "notice_period",
  joining: (e) => e.isActive && e.joiningSoon,
  incomplete: (e) => e.isActive && e.status !== "exited" && e.missing.length > 0,
  left: (e) => e.status === "exited" || !e.isActive,
};

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function EmployeesTab({ canManage, initialFilter }: { canManage: boolean; initialFilter: string | null }) {
  const { data, error, reload } = useApiData(load);
  const [filter, setFilter] = useState<Filter>(initialFilter && initialFilter in FILTERS ? (initialFilter as Filter) : "current");
  const [openId, setOpenId] = useLinkParam("employee");

  const employees = useMemo(() => data?.[0] ?? [], [data]);
  const departments = useMemo(() => [...new Set(employees.map((e) => e.department).filter(Boolean) as string[])].sort(), [employees]);
  const members = useMemo(() => employees.filter((e) => e.isActive).map((e) => ({ id: e.id, name: e.name })), [employees]);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  const [, settings, templates] = data;

  const rows: Row[] = employees.filter(FILTERS[filter]).map((e) => ({
    ...e,
    managerName: e.manager?.name ?? "",
    statusRank: e.status ? ["probation", "notice_period", "confirmed", "exited"].indexOf(e.status) : -1,
    checklist: e.onboarding ? "onboarding" : e.offboarding ? "offboarding" : "",
  }));

  const exportCsv = () => {
    const head = ["Employee ID", "Name", "Email", "Designation", "Department", "Type", "Status", "Joined", "Probation ends", "Last working day", "Reports to"];
    const body = rows.map((e) => [
      e.employeeCode, e.name, e.email, e.designation, e.department, e.employmentType ? TYPE_LABEL[e.employmentType] : "",
      e.status ? STATUS_META[e.status].label : "", e.dateOfJoining, e.probationEndDate, e.lastWorkingDay, e.manager?.name,
    ]);
    const csv = `\uFEFF${[head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `employees-${filter}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns: Column<Row>[] = [
    {
      id: "name",
      header: "Employee",
      sortKey: "name",
      cell: (e) => (
        <button type="button" onClick={() => setOpenId(e.id)} className="flex items-center gap-3 text-left">
          <UserAvatar name={e.name} />
          <span className="min-w-0">
            <span className="block truncate font-medium hover:underline">{e.name}</span>
            <span className="block truncate text-xs text-ink-subtle">{[e.designation, e.employeeCode].filter(Boolean).join(" · ") || e.email}</span>
          </span>
        </button>
      ),
    },
    { id: "department", header: "Department", sortKey: "department", cell: (e) => e.department ?? "—", className: "hidden md:table-cell" },
    {
      id: "type",
      header: "Type",
      sortKey: "employmentType",
      cell: (e) => (e.employmentType ? TYPE_LABEL[e.employmentType] : "—"),
      className: "hidden lg:table-cell",
    },
    {
      id: "status",
      header: "Status",
      sortKey: "statusRank",
      cell: (e) => (
        <div className="flex flex-wrap gap-1">
          {e.status ? <StatusPill {...STATUS_META[e.status]} /> : <StatusPill tone="neutral" label="No record" />}
          {e.joiningSoon && <StatusPill tone="blue" label="Joining soon" />}
          {e.probationOverdue && <StatusPill tone="danger" label="Probation overdue" />}
        </div>
      ),
    },
    {
      id: "dates",
      header: "Key date",
      sortKey: "dateOfJoining",
      className: "hidden sm:table-cell",
      cell: (e) =>
        e.status === "notice_period" || e.status === "exited" ? (
          <span className="text-sm">Last day {fmtDate(e.lastWorkingDay)}</span>
        ) : e.status === "probation" && e.probationEndDate ? (
          <span className="text-sm">Probation to {fmtDate(e.probationEndDate)}</span>
        ) : (
          <span className="text-sm">Joined {fmtDate(e.dateOfJoining)}</span>
        ),
    },
    { id: "manager", header: "Reports to", sortKey: "managerName", cell: (e) => e.manager?.name ?? "—", className: "hidden xl:table-cell" },
    {
      id: "checklist",
      header: "Checklist",
      sortKey: "checklist",
      className: "hidden lg:table-cell",
      cell: (e) => {
        const c = e.onboarding ?? e.offboarding;
        if (!c) return e.missing.length ? <span className="text-xs text-amber-700">{e.missing.length} detail{e.missing.length === 1 ? "" : "s"} missing</span> : <span className="text-xs text-ink-subtle">—</span>;
        return (
          <div className="grid w-28 gap-1">
            <span className="text-xs text-ink-muted">
              {e.onboarding ? "Joining" : "Leaving"} {c.done}/{c.total}
            </span>
            <span className="h-1.5 overflow-hidden rounded-full bg-surface">
              <span className="block h-full rounded-full bg-brand-purple" style={{ width: `${c.total ? (c.done / c.total) * 100 : 0}%` }} />
            </span>
          </div>
        );
      },
    },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs<Filter>
          value={filter}
          onChange={setFilter}
          options={(
            [
              ["current", "Current"],
              ["probation", "On probation"],
              ["notice", "Serving notice"],
              ["joining", "Joining soon"],
              ["incomplete", "Incomplete"],
              ["left", "Left"],
            ] as [Filter, string][]
          ).map(([value, label]) => ({ value, label, count: employees.filter(FILTERS[value]).length }))}
        />
        <Button variant="outline" size="sm" onClick={exportCsv}>
          <Download /> Export CSV
        </Button>
      </div>
      <p className="text-xs text-ink-muted">Everyone with a login is here. To add someone, invite them from Settings → Members; then complete their record here.</p>

      <DataTable
        data={rows}
        columns={columns}
        getRowId={(e) => e.id}
        searchKeys={["name", "email", "employeeCode", "designation", "department", "managerName"]}
        searchPlaceholder="Search name, ID, department…"
        pageSize={20}
        initialSort={{ key: "name", direction: "asc" }}
        emptyTitle="No one here"
      />

      <EmployeeSheet
        employeeId={openId}
        members={members}
        departments={departments}
        templates={templates}
        settings={settings}
        canManage={canManage}
        onClose={() => setOpenId(null)}
        onChanged={reload}
      />
    </div>
  );
}
