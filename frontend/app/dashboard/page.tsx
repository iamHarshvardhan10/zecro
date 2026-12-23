import { OverviewDashboard } from "@/components/dashboard/modules/overview/OverviewDashboard";

// The overview is put together per member from their permissions (GET /api/overview), so an
// employee, a manager, HR and the owner each see what matters to their role.
export default function DashboardOverviewPage() {
  return <OverviewDashboard />;
}
