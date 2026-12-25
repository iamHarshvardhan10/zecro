import type { HalfDayPeriod, LeaveDuration, LeaveType, PersonRef } from "@/types/leaves";

/** One member's day: one check-in, then one check-out. Times are ISO timestamps. */
export type AttendanceRecord = {
  id: string;
  /** "YYYY-MM-DD", the day in the organization's time zone. */
  date: string;
  checkInAt: string;
  checkInIp: string;
  /** Label of the office network the check-in came from. */
  checkInNetwork: string | null;
  checkOutAt: string | null;
  checkOutIp: string | null;
  checkOutNetwork: string | null;
  /** Null until checked out. */
  workedMinutes: number | null;
};

/** Where the current request comes from, and whether that is an office network. */
export type NetworkStatus = {
  ip: string | null;
  /** The organization has added at least one office network. */
  configured: boolean;
  /** The request comes from an office network, so the member can check in or out. */
  allowed: boolean;
  networkLabel: string | null;
  /** Set when the server can't see real IPs (deployment setup missing). */
  notice: string | null;
};

export type ApprovedLeave = {
  type: LeaveType;
  duration: LeaveDuration;
  halfDayPeriod: HalfDayPeriod | null;
};

export type MyAttendance = {
  timeZone: string;
  today: string;
  /** "YYYY-MM" */
  month: string;
  network: NetworkStatus;
  todayRecord: AttendanceRecord | null;
  leaveToday: ApprovedLeave | null;
  /** Today's holiday, by name. */
  holidayToday: string | null;
  records: AttendanceRecord[];
  summary: { daysPresent: number; workedMinutes: number; missingCheckOuts: number };
  /** Sees everyone's attendance (attendance.view). */
  canView: boolean;
  /** Manages office networks and the time zone (attendance.manage). */
  canManage: boolean;
};

export type TeamAttendanceStatus = "checked_in" | "checked_out" | "on_leave" | "holiday" | "absent";

export type TeamAttendanceRow = {
  member: PersonRef & { email: string; designation: string | null; department: string | null };
  status: TeamAttendanceStatus;
  leave: ApprovedLeave | null;
  record: AttendanceRecord | null;
};

export type TeamAttendanceDay = {
  date: string;
  today: string;
  timeZone: string;
  /** The holiday's name, if the office is closed that day. */
  holiday: string | null;
  members: TeamAttendanceRow[];
  summary: { total: number; checkedIn: number; checkedOut: number; onLeave: number; holiday: number; absent: number };
};

export type OfficeNetwork = {
  id: string;
  label: string;
  /** Normalized, always with a prefix: "203.0.113.7/32". */
  cidr: string;
  /** For display: a single address without "/32". */
  display: string;
  /** A private LAN address (192.168.x.x, 10.x.x.x…) that the server normally never sees. */
  isLocal: boolean;
  addedBy: PersonRef | null;
  createdAt: string;
};

export type OfficeNetworkSettings = {
  networks: OfficeNetwork[];
  timeZone: string;
  /** The IP the admin is using right now, offered as "Add my current IP". */
  currentIp: string | null;
  /** The app is running locally, so every request looks like it comes from this machine (::1). */
  currentIpIsLoopback: boolean;
  notice: string | null;
};
