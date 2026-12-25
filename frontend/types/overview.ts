import type { CrmOverview } from "@/types/crm";
import type { Priority, ProjectStatus, TaskStatus } from "@/types/dashboard";
import type { HrDashboard } from "@/types/hr";
import type { LeaveBalance, LeaveType } from "@/types/leaves";
import type { MyPayslip } from "@/types/payroll";

type Ref = { id: string; name: string };

/**
 * GET /api/overview. Each section is null when the member lacks the permission behind it
 * (or the section failed to load), so the page shows only what is useful for their role.
 */
export type Overview = {
  today: string;
  role: string;
  me: OverviewMe;
  approvals: OverviewApprovals | null;
  team: OverviewTeam | null;
  people: OverviewPeople | null;
  sales: OverviewSales | null;
  finance: OverviewFinance | null;
  inventory: OverviewInventory | null;
  payroll: OverviewPayroll | null;
  activity: OverviewActivity[] | null;
};

export type OverviewMe = {
  attendance: {
    configured: boolean;
    checkInAt: string | null;
    checkOutAt: string | null;
    leaveToday: { type: LeaveType; duration: "full_day" | "half_day"; halfDayPeriod: string | null } | null;
    /** Today's holiday, by name. */
    holidayToday: string | null;
  } | null;
  tasks: {
    open: number;
    inProgress: number;
    carriedOver: number;
    doneToday: number;
    items: {
      id: string;
      title: string;
      status: TaskStatus;
      priority: Priority;
      project: Ref | null;
      pendingDays: number;
    }[];
  } | null;
  leave: {
    balance: LeaveBalance;
    upcoming: {
      id: string;
      type: LeaveType;
      status: "pending" | "approved";
      from: string;
      to: string;
      days: number;
      halfDay: boolean;
    }[];
  } | null;
  latestPayslip: MyPayslip | null;
  assets: number | null;
  projects: OverviewProject[] | null;
  followUps: {
    total: number;
    overdue: number;
    dueToday: number;
    items: {
      id: string;
      type: string;
      subject: string;
      dueAt: string;
      overdue: boolean;
      client: Ref | null;
      deal: { id: string; title: string } | null;
    }[];
  } | null;
};

export type OverviewProject = {
  id: string;
  name: string;
  client: Ref | null;
  status: ProjectStatus;
  progress: number;
  dueDate: string | null;
  isOverdue: boolean;
  isLead?: boolean;
  lead?: Ref | null;
};

export type PendingLeave = {
  id: string;
  user: Ref;
  type: LeaveType;
  from: string;
  to: string;
  days: number;
  halfDay: boolean;
  reason: string;
  createdAt: string;
};

export type OverviewApprovals = { pendingLeaves: number; leaves: PendingLeave[] };

export type OverviewTeam = {
  attendance: {
    summary: { total: number; checkedIn: number; checkedOut: number; onLeave: number; holiday: number; absent: number };
    notIn: { id: string; name: string; designation: string | null }[];
  } | null;
  tasks: {
    open: number;
    done: number;
    withoutTasks: number;
    members: { member: Ref; open: number; done: number; urgent: number }[];
  } | null;
  projects: OverviewProject[] | null;
};

export type OverviewPeople = {
  stats: HrDashboard["stats"];
  probationDue: HrDashboard["probationDue"];
  upcomingJoiners: HrDashboard["upcomingJoiners"];
  leaving: HrDashboard["leaving"];
  onLeaveToday: HrDashboard["onLeaveToday"];
  celebrations: (Ref & { kind: "birthday" | "anniversary"; inDays: number; years?: number; date: string })[];
  openChecklists: number;
};

export type OverviewSales = {
  pipeline: CrmOverview;
  proposals: {
    awaiting: number;
    awaitingValue: number;
    viewed: number;
    expiringSoon: {
      id: string;
      number: string;
      title: string;
      client: Ref | null;
      value: number;
      status: "sent" | "viewed";
      validUntil: string;
      expired: boolean;
    }[];
  } | null;
};

export type OverviewFinance = {
  outstanding: number;
  overdue: number;
  overdueCount: number;
  receivedThisMonth: number;
  drafts: number;
  overdueInvoices: {
    id: string;
    number: string | null;
    title: string | null;
    client: Ref;
    dueDate: string;
    balance: number;
    daysOverdue: number;
  }[];
};

export type OverviewInventory = {
  stats: {
    items: number;
    lowStock: number;
    outOfStock: number;
    expiringBatches: number;
    openPurchaseOrders: number;
    assets: { available: number; assigned: number; inRepair: number };
  };
  reorder: { id: string; name: string; unit: string; onHand: number; reorderLevel: number | null; status: "low" | "out" }[];
};

export type OverviewPayroll = {
  year: number;
  month: number;
  label: string;
  employees: number;
  generated: number;
  sent: number;
};

export type OverviewActivity = {
  id: string;
  actor: Ref | null;
  action: string;
  target: string;
  createdAt: string;
};
