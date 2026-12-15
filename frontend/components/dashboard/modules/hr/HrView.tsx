"use client";

import { CalendarOff, Plane, UserRound, Wallet } from "lucide-react";
import Link from "next/link";

import { DonutChart } from "@/components/dashboard/charts/DonutChart";
import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { buttonVariants } from "@/components/ui/button";
import { EMPLOYEE_STATUS } from "@/constants/dashboard/status";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAppSelector } from "@/redux/hooks";
import { selectEmployees, selectLeaveRequests } from "@/redux/slices/hrSlice";
import type { Employee } from "@/types/dashboard";


const COLUMNS: Column<Employee>[] = [
  {
    id: "name",
    header: "Employee",
    sortKey: "name",
    cell: (e) => (
      <div className="flex items-center gap-3">
        <UserAvatar name={e.name} />
        <div>
          <p className="font-medium">{e.name}</p>
          <p className="text-xs text-ink-subtle">{e.position}</p>
        </div>
      </div>
    ),
  },
  { id: "department", header: "Department", sortKey: "department", cell: (e) => e.department, className: "hidden md:table-cell" },
  { id: "status", header: "Status", sortKey: "status", cell: (e) => <StatusPill {...EMPLOYEE_STATUS[e.status]} /> },
  { id: "joined", header: "Joined", sortKey: "joinedAt", cell: (e) => formatDate(e.joinedAt), className: "hidden lg:table-cell" },
  { id: "salary", header: "Salary", sortKey: "salary", align: "right", cell: (e) => formatCurrency(e.salary), className: "hidden sm:table-cell" },
];

export function HrView() {
  const employees = useAppSelector(selectEmployees);
  const leave = useAppSelector(selectLeaveRequests);

  const monthlyPayroll = employees.reduce((sum, e) => sum + e.salary, 0) / 12;
  const onLeave = employees.filter((e) => e.status === "on_leave").length;
  const pending = leave.filter((r) => r.status === "pending").length;

  const departments = Object.entries(
    employees.reduce<Record<string, number>>((acc, e) => {
      acc[e.department] = (acc[e.department] ?? 0) + 1;
      return acc;
    }, {}),
  ).map(([department, value]) => ({
    key: department.toLowerCase(),
    label: department,
    value,
  }));

  return (
    <>
      <PageHeader
        title="People"
        description="Your team directory, time off and payroll at a glance."
        actions={
          <Link href="/dashboard/leaves" className={cn(buttonVariants({ variant: "outline" }), "rounded-full")}>
            <CalendarOff /> Leaves &amp; allowances
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Headcount" value={String(employees.length)} change={14.3} hint="vs last year" icon={UserRound} accent="purple" />
        <StatCard label="Monthly payroll" value={formatCurrency(monthlyPayroll)} icon={Wallet} accent="blue" hint="gross" />
        <StatCard label="On leave" value={String(onLeave)} icon={Plane} accent="lime" hint="today" />
        <StatCard label="Pending requests" value={String(pending)} icon={CalendarOff} accent="purple" hint="awaiting review" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard title="Directory" description="Everyone at the company" className="xl:col-span-2">
          <DataTable
            data={employees}
            columns={COLUMNS}
            getRowId={(e) => e.id}
            searchKeys={["name", "department", "position"]}
            searchPlaceholder="Search people…"
            pageSize={6}
          />
        </SectionCard>
        <SectionCard title="Departments" description="Headcount split">
          <DonutChart data={departments} centerLabel="Employees" centerValue={String(employees.length)} />
        </SectionCard>
      </div>

    </>
  );
}
