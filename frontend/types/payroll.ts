import type { LeaveType } from "./leaves";

export type ComponentType = "earning" | "deduction";
export type SalaryComponent = { key: string; label: string; type: ComponentType };
export type WeeklyOff = "sat_sun" | "sun" | "sun_alt_sat" | "sun_odd_sat";

/** A member's own payroll rules; null = the organization's rule. */
export type MemberRules = {
  weeklyOff: WeeklyOff | null;
  countAbsences: boolean | null;
  halfDayHours: number | null;
  sandwichRule: boolean | null;
};

export type PayrollSettings = {
  components: SalaryComponent[];
  paidLeaveTypes: LeaveType[];
  countAbsences: boolean;
  /** Checked in but worked fewer hours than this: half a day of loss of pay. */
  halfDayHours: number;
  weeklyOff: WeeklyOff;
  sandwichRule: boolean;
  templateId: string | null;
  template: { id: string; name: string } | null;
  /** A salary-slip template to offer while none is chosen. */
  suggestedTemplate: { id: string; name: string } | null;
  /** Fields a slip fills in (besides each component's key). */
  fields: { key: string; label: string }[];
};

export type PayrollSettingsInput = Partial<
  Pick<PayrollSettings, "components" | "paidLeaveTypes" | "countAbsences" | "halfDayHours" | "weeklyOff" | "sandwichRule" | "templateId">
>;

export type PayrollMember = {
  id: string;
  name: string;
  email: string;
  designation: string | null;
  department: string | null;
  dateOfJoining: string | null;
};

export type EmployeeSalary = {
  amounts: Record<string, number>;
  employeeCode: string | null;
  pan: string | null;
  bankName: string | null;
  bankAccount: string | null;
  rules: MemberRules;
  updatedAt: string;
};

export type SalaryInput = Omit<EmployeeSalary, "updatedAt">;

export type SalaryRow = {
  member: PayrollMember;
  salary: EmployeeSalary | null;
  monthly: { gross: number; deductions: number; net: number } | null;
};

export type LopDetail = {
  date: string;
  kind: "before_joining" | "after_leaving" | "unpaid_leave" | "absent" | "short_day" | "sandwiched_off";
  days: number;
};

export type SlipLine = { key: string; label: string; amount: number };

export type SlipPreview = {
  earnings: SlipLine[];
  deductions: SlipLine[];
  grossEarnings: number;
  dayRate: number;
  lopDays: number;
  lopAmount: number;
  totalDeductions: number;
  netPay: number;
  paidDays: number;
  workingDays: number;
  lop: {
    workingDays: number;
    beforeJoining: number;
    afterLeaving: number;
    unpaidLeave: number;
    absent: number;
    shortDays: number;
    sandwiched: number;
    days: number;
    details: LopDetail[];
  };
};

export type PayslipRef = {
  id: string;
  status: "draft" | "sent";
  documentId: string | null;
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  lopDays: number;
  sentAt: string | null;
  updatedAt: string;
  /** Leave, attendance or salary changed since it was generated. */
  outdated: boolean;
};

export type RunRow = { member: PayrollMember; preview: SlipPreview | null; payslip: PayslipRef | null };

export type PayrollRun = {
  year: number;
  month: number;
  label: string;
  template: { id: string; name: string } | null;
  rows: RunRow[];
};

export type PayslipSendResult = { delivered: boolean; message: string; payslip: PayslipRef };

export type MyPayslip = {
  id: string;
  year: number;
  month: number;
  label: string;
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  lopDays: number;
  sentAt: string;
};
