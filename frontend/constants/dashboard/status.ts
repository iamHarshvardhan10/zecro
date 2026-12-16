import type { StatusTone } from "@/types";
import type {
  ClientStatus,
  EmployeeStatus,
  EventType,
  ExpenseCategory,
  ExpenseStatus,
  InvoiceStatus,
  LeadStage,
  LeaveStatus,
  Priority,
  ProjectStatus,
  ProposalStatus,
  TaskStatus,
} from "@/types/dashboard";

/** Background/text classes per tone, shared by every badge in the app. */
export const TONE_CLASSES: Record<StatusTone, string> = {
  success: "bg-brand-lime-soft text-[#55700a]",
  warning: "bg-orange-50 text-orange-600",
  danger: "bg-red-50 text-red-600",
  info: "bg-brand-purple-soft text-[#7a3fc4]",
  blue: "bg-brand-blue-soft text-[#2f68c0]",
  neutral: "bg-surface text-ink-muted",
};

type StatusMeta = { label: string; tone: StatusTone };

export const CLIENT_STATUS: Record<ClientStatus, StatusMeta> = {
  active: { label: "Active", tone: "success" },
  inactive: { label: "Inactive", tone: "neutral" },
  churned: { label: "Churned", tone: "danger" },
};

export const LEAD_STAGES: Record<LeadStage, StatusMeta> = {
  new: { label: "New", tone: "neutral" },
  qualified: { label: "Qualified", tone: "blue" },
  proposal: { label: "Proposal", tone: "info" },
  negotiation: { label: "Negotiation", tone: "warning" },
  won: { label: "Won", tone: "success" },
  lost: { label: "Lost", tone: "danger" },
};

export const PROJECT_STATUS: Record<ProjectStatus, StatusMeta> = {
  planning: { label: "Planning", tone: "blue" },
  active: { label: "Active", tone: "info" },
  on_hold: { label: "On hold", tone: "warning" },
  completed: { label: "Completed", tone: "success" },
};

export const TASK_STATUS: Record<TaskStatus, StatusMeta> = {
  backlog: { label: "Backlog", tone: "neutral" },
  todo: { label: "To do", tone: "blue" },
  in_progress: { label: "In progress", tone: "info" },
  review: { label: "Review", tone: "warning" },
  done: { label: "Done", tone: "success" },
};

export const PRIORITY: Record<Priority, StatusMeta> = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "blue" },
  high: { label: "High", tone: "warning" },
  urgent: { label: "Urgent", tone: "danger" },
};

export const INVOICE_STATUS: Record<InvoiceStatus, StatusMeta> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent", tone: "blue" },
  paid: { label: "Paid", tone: "success" },
  overdue: { label: "Overdue", tone: "danger" },
};

export const PROPOSAL_STATUS: Record<ProposalStatus, StatusMeta> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent", tone: "blue" },
  viewed: { label: "Viewed", tone: "info" },
  accepted: { label: "Accepted", tone: "success" },
  declined: { label: "Declined", tone: "danger" },
};

export const EXPENSE_STATUS: Record<ExpenseStatus, StatusMeta> = {
  pending: { label: "Pending", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  payroll: "Payroll",
  software: "Software",
  marketing: "Marketing",
  office: "Office",
  travel: "Travel",
  equipment: "Equipment",
};

export const EMPLOYEE_STATUS: Record<EmployeeStatus, StatusMeta> = {
  active: { label: "Active", tone: "success" },
  remote: { label: "Remote", tone: "blue" },
  on_leave: { label: "On leave", tone: "warning" },
  offboarding: { label: "Offboarding", tone: "danger" },
};

export const LEAVE_STATUS: Record<LeaveStatus, StatusMeta> = {
  pending: { label: "Pending", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
};

/** Calendar event colours use the brand accents. */
export const EVENT_TYPE_STYLES: Record<EventType, { label: string; className: string }> = {
  meeting: { label: "Meeting", className: "border-brand-purple bg-brand-purple-soft" },
  work: { label: "Work", className: "border-amber-400 bg-amber-50" },
  deadline: { label: "Deadline", className: "border-brand-pink bg-[#fde8f4]" },
  call: { label: "Call", className: "border-brand-blue bg-brand-blue-soft" },
  site_visit: { label: "Site visit", className: "border-brand-lime bg-brand-lime-soft" },
  personal: { label: "Personal", className: "border-slate-400 bg-slate-100" },
};
