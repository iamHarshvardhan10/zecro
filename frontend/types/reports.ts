import type { DealStage } from "@/types/crm";
import type { LeaveType } from "@/types/leaves";
import type { ProjectStatus } from "@/types/projects";

export type ReportSection = "sales" | "invoices" | "profit" | "work" | "people" | "inventory";
export type ReportDownload = { key: string; section: ReportSection; label: string; description: string; now: boolean };
export type ReportOptions = { sections: ReportSection[]; downloads: ReportDownload[]; maxMonths: number };
/** Whole months, "2026-04". */
export type ReportMonths = { from: string; to: string };
export type ReportPeriod = { from: string; to: string; today: string; previous: { from: string; to: string } | null };

type Group<T> = { key: string; label: string } & T;
type Change = number | null | undefined;

export type SalesReport = {
  ownOnly: boolean;
  totals: { wonValue: number; won: number; lost: number; created: number; winRate: number | null; averageDeal: number | null; daysToWin: number | null };
  change: { wonValue: Change };
  months: { month: string; wonValue: number; won: number; lost: number; created: number }[];
  now: { openValue: number; weighted: number; stages: { stage: DealStage; count: number; value: number }[] };
  owners: Group<{ won: number; wonValue: number; lost: number; winRate: number | null }>[];
  sources: Group<{ created: number; won: number; wonValue: number }>[];
  lostReasons: Group<{ count: number; value: number }>[];
  proposals: {
    sent: number;
    accepted: number;
    declined: number;
    waiting: number;
    acceptedValue: number;
    acceptanceRate: number | null;
    daysToAnswer: number | null;
  } | null;
};

export type InvoicesReport = {
  totals: { invoiced: number; count: number; received: number; gst: number; tds: number; daysToPay: number | null };
  change: { invoiced: Change; received: Change };
  months: { month: string; invoiced: number; received: number }[];
  now: { owed: number; overdue: number; overdueCount: number; ages: Group<{ count: number; amount: number }>[] };
  clients: Group<{ invoiced: number; received: number; owed: number }>[];
};

export type ProfitReport = {
  totals: { revenue: number; costs: number; profit: number; margin: number | null; salaries: number; expenses: number; bills: number; netCash: number };
  change: { revenue?: Change; costs?: Change; profit?: Change };
  months: { month: string; revenue: number; costs: number; profit: number; cashIn: number; cashOut: number; netCash: number; gstNet: number }[];
  categories: Group<{ amount: number; share: number | null }>[];
  projects: { id: string; name: string; client: string | null; revenue: number; costs: number; profit: number; margin: number | null }[];
  overhead: number;
};

export type WorkReport = {
  projects: {
    active: number;
    late: number;
    list: {
      id: string;
      name: string;
      client: string | null;
      lead: string | null;
      status: ProjectStatus;
      progress: number;
      dueDate: string | null;
      late: boolean;
      done: number;
      open: number;
    }[];
  } | null;
  tasks: {
    done: number;
    change: Change;
    onTimeRate: number | null;
    openNow: number;
    lateNow: number;
    months: { month: string; done: number }[];
    people: Group<{ done: number; open: number; late: number; onTimeRate: number | null }>[];
  } | null;
};

export type PeopleReport = {
  headcount: {
    count: number;
    joined: number;
    left: number;
    turnover: number | null;
    months: { month: string; joined: number; left: number }[];
    departments: Group<{ count: number }>[];
  } | null;
  leave: {
    days: number;
    types: { type: LeaveType; days: number }[];
    months: { month: string; leave: number }[];
    people: { id: string; name: string; days: number }[];
  } | null;
  attendance: {
    tracked: boolean;
    rate: number | null;
    averageHours: number | null;
    people: { id: string; name: string; present: number; expected: number; rate: number | null; averageHours: number | null }[];
  } | null;
  payroll: { gross: number; net: number; deductions: number; lopDays: number; slips: number; months: { month: string; gross: number; net: number; slips: number }[] } | null;
};

export type InventoryReport = {
  totals: { received: number; used: number; ordered: number; orders: number };
  months: { month: string; received: number; used: number }[];
  now: { stockValue: number; stockItems: number; low: number; out: number; locations: { id: string; name: string; value: number }[] };
  items: Group<{ unit: string; quantity: number; value: number }>[];
  suppliers: Group<{ orders: number; total: number }>[];
};

export type ReportData = {
  sales: SalesReport;
  invoices: InvoicesReport;
  profit: ProfitReport;
  work: WorkReport;
  people: PeopleReport;
  inventory: InventoryReport;
};
export type ReportResult<S extends ReportSection = ReportSection> = { period: ReportPeriod; report: ReportData[S] };
