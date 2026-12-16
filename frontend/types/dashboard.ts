import type { LucideIcon } from "lucide-react";

import type { Accent } from "./index";

/* ------------------------------------------------------------------ */
/* Shared                                                              */
/* ------------------------------------------------------------------ */

export type ID = string;
/** ISO date string, e.g. "2026-11-27". */
export type ISODate = string;

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Optional counter shown on the right of the menu item. */
  badge?: string;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export type Kpi = {
  id: string;
  label: string;
  value: string;
  /** Percentage change vs previous period. Negative = down. */
  change: number;
  hint: string;
  icon: LucideIcon;
  accent: Accent;
};

export type Person = {
  id: ID;
  name: string;
  email: string;
  role: string;
};

/* ------------------------------------------------------------------ */
/* CRM                                                                 */
/* ------------------------------------------------------------------ */

export type ClientStatus = "active" | "inactive" | "churned";

export type Client = {
  id: ID;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: ClientStatus;
  industry: string;
  lifetimeValue: number;
  owner: string;
  createdAt: ISODate;
};

export type LeadStage =
  | "new"
  | "qualified"
  | "proposal"
  | "negotiation"
  | "won"
  | "lost";

export type Lead = {
  id: ID;
  title: string;
  company: string;
  contact: string;
  value: number;
  stage: LeadStage;
  probability: number;
  owner: string;
  expectedClose: ISODate;
};

/* ------------------------------------------------------------------ */
/* Projects & tasks                                                    */
/* ------------------------------------------------------------------ */

export type ProjectStatus = "planning" | "active" | "on_hold" | "completed";

export type Project = {
  id: ID;
  name: string;
  client: string;
  status: ProjectStatus;
  progress: number;
  budget: number;
  spent: number;
  startDate: ISODate;
  dueDate: ISODate;
  team: string[];
  accent: Accent;
};

export type TaskStatus = "backlog" | "todo" | "in_progress" | "review" | "done";
export type Priority = "low" | "medium" | "high" | "urgent";

export type Task = {
  id: ID;
  title: string;
  project: string;
  assignee: string;
  status: TaskStatus;
  priority: Priority;
  dueDate: ISODate;
  tags: string[];
};

/* ------------------------------------------------------------------ */
/* Sales documents                                                     */
/* ------------------------------------------------------------------ */

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue";

export type Invoice = {
  id: ID;
  number: string;
  client: string;
  amount: number;
  issueDate: ISODate;
  dueDate: ISODate;
  status: InvoiceStatus;
};

export type ProposalStatus =
  | "draft"
  | "sent"
  | "viewed"
  | "accepted"
  | "declined";

export type Proposal = {
  id: ID;
  title: string;
  client: string;
  value: number;
  status: ProposalStatus;
  sentAt: ISODate | null;
  validUntil: ISODate;
  owner: string;
};

/* ------------------------------------------------------------------ */
/* Scheduling                                                          */
/* ------------------------------------------------------------------ */

export type EventType = "meeting" | "work" | "deadline" | "call" | "site_visit" | "personal";

export type CalendarEvent = {
  id: ID;
  title: string;
  type: EventType;
  /** 0 = Monday … 6 = Sunday, within the displayed week. */
  day: number;
  /** Start hour in 24h format, may be fractional (9.5 = 09:30). */
  start: number;
  /** Duration in hours. */
  duration: number;
  attendees: string[];
  location?: string;
};

/* ------------------------------------------------------------------ */
/* Finance                                                             */
/* ------------------------------------------------------------------ */

export type ExpenseCategory =
  | "payroll"
  | "software"
  | "marketing"
  | "office"
  | "travel"
  | "equipment";

export type ExpenseStatus = "pending" | "approved" | "rejected";

export type Expense = {
  id: ID;
  description: string;
  category: ExpenseCategory;
  amount: number;
  date: ISODate;
  submittedBy: string;
  status: ExpenseStatus;
};

export type Budget = {
  category: ExpenseCategory;
  limit: number;
  spent: number;
};

/* ------------------------------------------------------------------ */
/* Inventory                                                           */
/* ------------------------------------------------------------------ */

export type Product = {
  id: ID;
  sku: string;
  name: string;
  category: string;
  stock: number;
  reorderLevel: number;
  unitCost: number;
  unitPrice: number;
  supplier: string;
  warehouse: string;
};

/* ------------------------------------------------------------------ */
/* HR                                                                  */
/* ------------------------------------------------------------------ */

export type EmployeeStatus = "active" | "on_leave" | "remote" | "offboarding";

export type Employee = {
  id: ID;
  name: string;
  email: string;
  department: string;
  position: string;
  status: EmployeeStatus;
  salary: number;
  joinedAt: ISODate;
};

export type LeaveStatus = "pending" | "approved" | "rejected";

export type LeaveRequest = {
  id: ID;
  employee: string;
  type: "vacation" | "sick" | "personal" | "parental";
  from: ISODate;
  to: ISODate;
  days: number;
  status: LeaveStatus;
};

/* ------------------------------------------------------------------ */
/* Activity & notifications                                            */
/* ------------------------------------------------------------------ */

export type Activity = {
  id: ID;
  actor: string;
  action: string;
  target: string;
  time: string;
};

export type Notification = {
  id: ID;
  title: string;
  description: string;
  time: string;
  read: boolean;
};

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

export type ReportDefinition = {
  id: ID;
  name: string;
  description: string;
  category: "Sales" | "Finance" | "Operations" | "People";
  /** Which dataset the CSV export uses. */
  dataset: "invoices" | "expenses" | "clients" | "employees" | "products";
};
