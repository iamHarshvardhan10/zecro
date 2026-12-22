"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { usePermission } from "@/hooks/useSession";

import { MyPayslips } from "./MyPayslips";
import { PayrollRunView } from "./PayrollRunView";
import { PayrollSettingsView } from "./PayrollSettingsView";
import { SalariesView } from "./SalariesView";

type Tab = "run" | "salaries" | "settings" | "mine";
const TABS: { value: Tab; label: string }[] = [
  { value: "run", label: "Monthly run" },
  { value: "salaries", label: "Salaries" },
  { value: "settings", label: "Settings" },
  { value: "mine", label: "My payslips" },
];

export function PayrollView() {
  const router = useRouter();
  const params = useSearchParams();
  const canView = usePermission("payroll.view");
  const canManage = usePermission("payroll.view", "payroll.manage");

  const requested = params.get("tab") as Tab | null;
  const tab: Tab = canView ? (TABS.some((t) => t.value === requested) ? requested! : "run") : "mine";
  const setTab = (next: Tab) => router.replace(next === "run" ? "/dashboard/payroll" : `/dashboard/payroll?tab=${next}`);

  return (
    <>
      <PageHeader
        title={canView ? "Payroll" : "My payslips"}
        description={
          canView
            ? "Salaries, monthly salary slips with loss of pay from leave and attendance, emailed as PDF and Word."
            : "Your monthly salary slips."
        }
      />
      {canView && <FilterTabs value={tab} onChange={setTab} options={TABS} className="self-start" />}
      {tab === "run" && <PayrollRunView canManage={canManage} onOpenTab={setTab} />}
      {tab === "salaries" && <SalariesView canManage={canManage} />}
      {tab === "settings" && <PayrollSettingsView canManage={canManage} />}
      {tab === "mine" && <MyPayslips />}
    </>
  );
}
