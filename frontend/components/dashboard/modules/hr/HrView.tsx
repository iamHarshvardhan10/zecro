"use client";

import { ShieldAlert } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { usePermission } from "@/hooks/useSession";

import { ChecklistsTab } from "./ChecklistsTab";
import { DashboardTab } from "./DashboardTab";
import { EmployeesTab } from "./EmployeesTab";
import { HrSettingsTab } from "./HrSettingsTab";

export type HrTab = "dashboard" | "employees" | "checklists" | "settings";
const TABS: { value: HrTab; label: string }[] = [
  { value: "dashboard", label: "Dashboard" },
  { value: "employees", label: "Employees" },
  { value: "checklists", label: "Joining & leaving" },
  { value: "settings", label: "Settings" },
];

export function HrView() {
  const router = useRouter();
  const params = useSearchParams();
  const canView = usePermission("hr.view");
  const canManage = usePermission("hr.view", "hr.manage");

  const requested = params.get("tab") as HrTab | null;
  const tab: HrTab = TABS.some((t) => t.value === requested) ? requested! : "dashboard";
  const open = (next: HrTab, extra?: Record<string, string>) => {
    const q = new URLSearchParams({ ...(next === "dashboard" ? {} : { tab: next }), ...(extra ?? {}) }).toString();
    router.replace(q ? `/dashboard/hr?${q}` : "/dashboard/hr");
  };

  return (
    <>
      <PageHeader
        title="People"
        description="HR administration: employment records, probation and exits, joining and leaving checklists, letters and documents."
      />
      {!canView ? (
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState
            icon={ShieldAlert}
            title="People is for HR and admins"
            description="To see your colleagues, open Team. Your own payslips, leave and equipment are under Payroll, Leaves and Inventory."
          />
        </div>
      ) : (
        <>
          <FilterTabs value={tab} onChange={(t) => open(t)} options={TABS} className="self-start" />
          {tab === "dashboard" && <DashboardTab onOpen={open} />}
          {tab === "employees" && <EmployeesTab canManage={canManage} initialId={params.get("employee")} initialFilter={params.get("filter")} />}
          {tab === "checklists" && <ChecklistsTab canManage={canManage} onOpenEmployee={(id) => open("employees", { employee: id })} />}
          {tab === "settings" && <HrSettingsTab canManage={canManage} />}
        </>
      )}
    </>
  );
}
