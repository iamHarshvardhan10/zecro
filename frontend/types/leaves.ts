import type { WeeklyOff } from "./payroll";

export type PersonRef = { id: string; name: string };

export type LeaveType = "vacation" | "sick" | "personal" | "parental";
export type LeaveDuration = "full_day" | "half_day";
export type HalfDayPeriod = "first_half" | "second_half";
export type LeaveRequestStatus = "pending" | "approved" | "rejected" | "cancelled";

/** A member's leave for one calendar year. Days can be halves (e.g. 7.5). */
export type LeaveBalance = {
  year: number;
  /** Allowance set by HR. */
  total: number;
  approved: number;
  /** Waiting for approval; these days are held back. */
  pending: number;
  /** total − approved */
  remaining: number;
  /** What can still be asked for: remaining − pending. */
  available: number;
  /** HR has set an allowance for this year. */
  isSet: boolean;
};

export type LeaveRequest = {
  id: string;
  user: PersonRef;
  type: LeaveType;
  duration: LeaveDuration;
  halfDayPeriod: HalfDayPeriod | null;
  from: string;
  to: string;
  /** Working days under the member's weekly off, without holidays, or 0.5 for a half day. */
  days: number;
  reason: string;
  status: LeaveRequestStatus;
  reviewedBy: PersonRef | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  canCancel: boolean;
  canReview: boolean;
};

export type MyLeaves = {
  balance: LeaveBalance;
  /** The member's weekly off (their own from Payroll, else the organization's): which days a request counts. */
  weeklyOff: WeeklyOff;
  /** Holidays (ISO dates) of last year to next year; they don't use leave. */
  holidays: string[];
  requests: LeaveRequest[];
  /** May see everyone's requests and allowances (hr.view or leaves.approve). */
  canView: boolean;
  /** Gets the request emails and approves or rejects leave (leaves.approve). */
  canApprove: boolean;
  /** May set yearly allowances (hr.manage). */
  canManage: boolean;
};

export type HolidayInput = { date: string; name: string };
export type Holiday = HolidayInput & { id: string };
export type HolidayYear = { year: number; holidays: Holiday[]; canManage: boolean };
/** Leave requests that cover the date and now use a different number of days. */
export type HolidayChange = { leavesChanged: number };

export type LeaveApplyInput = {
  type: LeaveType;
  duration: LeaveDuration;
  halfDayPeriod: HalfDayPeriod | null;
  from: string;
  to: string | null;
  reason: string;
};

export type LeaveApplyResult = { request: LeaveRequest; balance: LeaveBalance; emailed: number };

export type MemberAllowance = {
  member: PersonRef & { email: string; designation: string | null };
  balance: LeaveBalance;
};
