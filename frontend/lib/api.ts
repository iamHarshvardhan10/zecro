import type {
  Invitation,
  InvitationPreview,
  InvitationSendResult,
  Member,
  OrganizationWithUsage,
  PermissionGroup,
  Plan,
  Role,
  Session,
} from "@/types/auth";
import type {
  AttendanceRecord,
  MyAttendance,
  OfficeNetwork,
  OfficeNetworkSettings,
  TeamAttendanceDay,
} from "@/types/attendance";
import type {
  DiscussionAssignee,
  DiscussionDay,
  DiscussionExportLayout,
  DiscussionPointInput,
  DiscussionSendResult,
  PersonRef,
} from "@/types/discussions";
import type {
  LeaveApplyInput,
  LeaveApplyResult,
  LeaveBalance,
  LeaveRequest,
  LeaveRequestStatus,
  MemberAllowance,
  MyLeaves,
} from "@/types/leaves";
import type {
  DocumentCategory,
  DocumentDetail,
  DocumentInput,
  DocumentSendInput,
  DocumentSendResult,
  DocumentSummary,
  TemplateDetail,
  TemplateInput,
  TemplateSummary,
} from "@/types/documents";
import type {
  MyPayslip,
  PayrollRun,
  PayrollSettings,
  PayrollSettingsInput,
  PayslipSendResult,
  RunRow,
  EmployeeSalary,
  SalaryInput,
  SalaryRow,
} from "@/types/payroll";
import type { ProjectInput, ProjectItem, ProjectList, ProjectMember } from "@/types/projects";
import type { ScheduleEvent, ScheduleEventInput, ScheduleSaveResult, ScheduleUpcoming } from "@/types/schedule";
import type { DailyTask, TaskDay, TaskInput } from "@/types/tasks";
import type { MyProfileInput, TeamMember, TeamMemberAdminInput, TeamMemberDetail } from "@/types/team";

/** Error thrown for non-2xx responses. `fieldErrors` maps "user.email" → message. */
export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type ErrorBody = { message?: string; errors?: { field: string; message: string }[] };

/** Calls the backend through the Next.js /api rewrite (same origin, cookie sent automatically). */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }

  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as T & ErrorBody;

  if (!res.ok) {
    const fieldErrors: Record<string, string> = {};
    for (const e of data.errors ?? []) fieldErrors[e.field] ??= e.message;
    const fallback = res.status >= 500 ? "Something went wrong. Please try again." : "Request failed";
    throw new ApiError(res.status, data.message ?? fallback, fieldErrors);
  }
  return data;
}

export type RegisterInput = {
  organization: {
    name: string;
    industry?: string;
    size?: string;
    country?: string;
    phone?: string;
    website?: string;
  };
  user: { name: string; email: string; password: string };
  planCode: string;
};

export type OrganizationUpdate = Partial<{
  name: string;
  industry: string;
  size: string;
  country: string;
  phone: string;
  website: string;
  address: string;
}>;

export type RoleInput = { name: string; description?: string; permissions: string[] };

export const api = {
  // Auth
  register: (input: RegisterInput) => request<Session>("POST", "/auth/register", input),
  login: (email: string, password: string) => request<Session>("POST", "/auth/login", { email, password }),
  logout: () => request<{ message: string }>("POST", "/auth/logout"),
  me: () => request<Session>("GET", "/auth/me"),

  // Plans
  plans: () => request<{ plans: Plan[] }>("GET", "/plans").then((r) => r.plans),

  // Organization
  organization: () =>
    request<{ organization: OrganizationWithUsage }>("GET", "/organization").then((r) => r.organization),
  updateOrganization: (data: OrganizationUpdate) =>
    request<{ organization: OrganizationWithUsage }>("PATCH", "/organization", data).then((r) => r.organization),
  changePlan: (planCode: string) =>
    request<{ organization: OrganizationWithUsage }>("PATCH", "/organization/plan", { planCode }).then(
      (r) => r.organization,
    ),

  // Members
  members: () => request<{ members: Member[] }>("GET", "/members").then((r) => r.members),
  updateMember: (id: string, data: { roleId?: string; isActive?: boolean }) =>
    request<{ member: Member }>("PATCH", `/members/${id}`, data).then((r) => r.member),
  removeMember: (id: string) => request<void>("DELETE", `/members/${id}`),

  // Invitations
  invitations: () => request<{ invitations: Invitation[] }>("GET", "/invitations").then((r) => r.invitations),
  invite: (email: string, roleId: string) =>
    request<InvitationSendResult>("POST", "/invitations", { email, roleId }),
  resendInvitation: (id: string) => request<InvitationSendResult>("POST", `/invitations/${id}/resend`),
  revokeInvitation: (id: string) => request<void>("DELETE", `/invitations/${id}`),
  invitationByToken: (token: string) =>
    request<{ invitation: InvitationPreview }>("GET", `/invitations/token/${encodeURIComponent(token)}`).then(
      (r) => r.invitation,
    ),
  acceptInvitation: (token: string, name: string, password: string) =>
    request<Session>("POST", `/invitations/token/${encodeURIComponent(token)}/accept`, { name, password }),

  // Roles
  roles: () => request<{ roles: Role[] }>("GET", "/roles").then((r) => r.roles),
  permissionCatalog: () =>
    request<{ groups: PermissionGroup[] }>("GET", "/roles/permissions").then((r) => r.groups),
  createRole: (data: RoleInput) => request<{ role: Role }>("POST", "/roles", data).then((r) => r.role),
  updateRole: (id: string, data: Partial<RoleInput>) =>
    request<{ role: Role }>("PATCH", `/roles/${id}`, data).then((r) => r.role),
  deleteRole: (id: string) => request<void>("DELETE", `/roles/${id}`),

  // Daily discussions (date is "YYYY-MM-DD")
  discussionDay: (date: string) =>
    request<{ day: DiscussionDay }>("GET", `/discussions/${date}`).then((r) => r.day),
  discussionAssignees: () =>
    request<{ members: DiscussionAssignee[] }>("GET", "/discussions/assignees").then((r) => r.members),
  setDiscussionScribe: (date: string, userId: string | null) =>
    request<{ day: DiscussionDay }>("PUT", `/discussions/${date}/scribe`, { userId }).then((r) => r.day),
  discussionMembers: () =>
    request<{ members: PersonRef[] }>("GET", "/discussions/members").then((r) => r.members),
  addDiscussionPoint: (date: string, point: DiscussionPointInput) =>
    request<{ day: DiscussionDay }>("POST", `/discussions/${date}/points`, point).then((r) => r.day),
  updateDiscussionPoint: (id: string, point: DiscussionPointInput) =>
    request<{ day: DiscussionDay }>("PATCH", `/discussions/points/${id}`, point).then((r) => r.day),
  deleteDiscussionPoint: (id: string) =>
    request<{ day: DiscussionDay }>("DELETE", `/discussions/points/${id}`).then((r) => r.day),
  sendDiscussionSummary: (date: string) => request<DiscussionSendResult>("POST", `/discussions/${date}/send`),
  // Team & profiles
  team: () => request<{ members: TeamMember[] }>("GET", "/team").then((r) => r.members),
  teamMember: (id: string) => request<{ member: TeamMemberDetail }>("GET", `/team/${id}`).then((r) => r.member),
  updateTeamMember: (id: string, data: TeamMemberAdminInput) =>
    request<{ member: TeamMemberDetail }>("PATCH", `/team/${id}`, data).then((r) => r.member),
  myProfile: () => request<{ member: TeamMemberDetail }>("GET", "/team/me").then((r) => r.member),
  updateMyProfile: (data: MyProfileInput) =>
    request<{ member: TeamMemberDetail }>("PUT", "/team/me", data).then((r) => r.member),

  // Daily tasks (date is "YYYY-MM-DD")
  /** isToday: the user's current day; unfinished tasks from earlier days are carried onto it first. */
  taskDay: (date: string, isToday = false) =>
    request<{ day: TaskDay }>("GET", `/tasks?${new URLSearchParams({ date, today: String(isToday) })}`).then(
      (r) => r.day,
    ),
  taskMembers: () => request<{ members: PersonRef[] }>("GET", "/tasks/members").then((r) => r.members),
  createTask: (data: TaskInput) => request<{ task: DailyTask }>("POST", "/tasks", data).then((r) => r.task),
  updateTask: (id: string, data: Partial<TaskInput>) =>
    request<{ task: DailyTask }>("PATCH", `/tasks/${id}`, data).then((r) => r.task),
  deleteTask: (id: string) => request<void>("DELETE", `/tasks/${id}`),

  // Leave
  myLeaves: (year: number) => request<MyLeaves>("GET", `/leaves/me?year=${year}`),
  applyLeave: (data: LeaveApplyInput) => request<LeaveApplyResult>("POST", "/leaves", data),
  cancelLeave: (id: string) => request<{ request: LeaveRequest }>("POST", `/leaves/${id}/cancel`).then((r) => r.request),
  leaveRequests: (year: number, status?: LeaveRequestStatus) =>
    request<{ requests: LeaveRequest[] }>(
      "GET",
      `/leaves/requests?${new URLSearchParams({ year: String(year), ...(status ? { status } : {}) })}`,
    ).then((r) => r.requests),
  reviewLeave: (id: string, decision: "approved" | "rejected", note: string | null) =>
    request<{ request: LeaveRequest }>("POST", `/leaves/${id}/review`, { decision, note }).then((r) => r.request),
  leaveAllowances: (year: number) =>
    request<{ year: number; members: MemberAllowance[] }>("GET", `/leaves/allowances?year=${year}`).then((r) => r.members),
  setLeaveAllowance: (userId: string, year: number, totalDays: number) =>
    request<{ balance: LeaveBalance }>("PUT", `/leaves/allowances/${userId}`, { year, totalDays }).then((r) => r.balance),

  // Attendance (check-in/out only work from an office network)
  myAttendance: (month?: string) =>
    request<MyAttendance>("GET", `/attendance/me${month ? `?${new URLSearchParams({ month })}` : ""}`),
  checkIn: () => request<{ record: AttendanceRecord }>("POST", "/attendance/check-in").then((r) => r.record),
  checkOut: () => request<{ record: AttendanceRecord }>("POST", "/attendance/check-out").then((r) => r.record),
  teamAttendance: (date?: string) =>
    request<TeamAttendanceDay>("GET", `/attendance/team${date ? `?${new URLSearchParams({ date })}` : ""}`),
  officeNetworks: () => request<OfficeNetworkSettings>("GET", "/attendance/networks"),
  addOfficeNetwork: (label: string, address: string) =>
    request<{ network: OfficeNetwork }>("POST", "/attendance/networks", { label, address }).then((r) => r.network),
  removeOfficeNetwork: (id: string) => request<void>("DELETE", `/attendance/networks/${id}`),
  setAttendanceTimeZone: (timeZone: string) =>
    request<{ timeZone: string }>("PUT", "/attendance/settings", { timeZone }).then((r) => r.timeZone),

  // Projects
  projects: () => request<ProjectList>("GET", "/projects"),
  projectMembers: () => request<{ members: ProjectMember[] }>("GET", "/projects/members").then((r) => r.members),
  createProject: (data: ProjectInput) =>
    request<{ project: ProjectItem }>("POST", "/projects", data).then((r) => r.project),
  updateProject: (id: string, data: ProjectInput) =>
    request<{ project: ProjectItem }>("PUT", `/projects/${id}`, data).then((r) => r.project),
  deleteProject: (id: string) => request<void>("DELETE", `/projects/${id}`),

  // Personal schedule (from/to are ISO timestamps)
  schedule: (from: string, to: string) =>
    request<{ events: ScheduleEvent[] }>("GET", `/schedule?${new URLSearchParams({ from, to })}`).then((r) => r.events),
  scheduleUpcoming: (limit = 5, days = 14) =>
    request<ScheduleUpcoming>("GET", `/schedule/upcoming?${new URLSearchParams({ limit: String(limit), days: String(days) })}`),
  createScheduleEvent: (data: ScheduleEventInput) => request<ScheduleSaveResult>("POST", "/schedule", data),
  updateScheduleEvent: (id: string, data: ScheduleEventInput) => request<ScheduleSaveResult>("PUT", `/schedule/${id}`, data),
  completeScheduleEvent: (id: string, completed: boolean) =>
    request<{ event: ScheduleEvent }>("POST", `/schedule/${id}/complete`, { completed }).then((r) => r.event),
  deleteScheduleEvent: (id: string, notify?: boolean) =>
    request<{ emailed: boolean }>(
      "DELETE",
      `/schedule/${id}${notify === undefined ? "" : `?${new URLSearchParams({ notify: String(notify) })}`}`,
    ),

  // Documents & templates (Word-like designer; files are rendered on the server)
  documentTemplates: (category?: DocumentCategory) =>
    request<{ templates: TemplateSummary[] }>(
      "GET",
      `/documents/templates${category ? `?${new URLSearchParams({ category })}` : ""}`,
    ).then((r) => r.templates),
  documentTemplate: (id: string) =>
    request<{ template: TemplateDetail }>("GET", `/documents/templates/${id}`).then((r) => r.template),
  createDocumentTemplate: (data: TemplateInput) =>
    request<{ template: TemplateDetail }>("POST", "/documents/templates", data).then((r) => r.template),
  updateDocumentTemplate: (id: string, data: TemplateInput) =>
    request<{ template: TemplateDetail }>("PATCH", `/documents/templates/${id}`, data).then((r) => r.template),
  duplicateDocumentTemplate: (id: string) =>
    request<{ template: TemplateDetail }>("POST", `/documents/templates/${id}/duplicate`).then((r) => r.template),
  deleteDocumentTemplate: (id: string) => request<void>("DELETE", `/documents/templates/${id}`),
  downloadDocumentTemplate: (id: string, format: "pdf" | "docx") =>
    download(`/documents/templates/${id}/${format}`, `template.${format}`),

  documents: (category?: DocumentCategory) =>
    request<{ documents: DocumentSummary[] }>(
      "GET",
      `/documents${category ? `?${new URLSearchParams({ category })}` : ""}`,
    ).then((r) => r.documents),
  document: (id: string) => request<{ document: DocumentDetail }>("GET", `/documents/${id}`).then((r) => r.document),
  createDocument: (data: DocumentInput) =>
    request<{ document: DocumentDetail }>("POST", "/documents", data).then((r) => r.document),
  updateDocument: (id: string, data: DocumentInput) =>
    request<{ document: DocumentDetail }>("PATCH", `/documents/${id}`, data).then((r) => r.document),
  duplicateDocument: (id: string) =>
    request<{ document: DocumentDetail }>("POST", `/documents/${id}/duplicate`).then((r) => r.document),
  deleteDocument: (id: string) => request<void>("DELETE", `/documents/${id}`),
  downloadDocument: (id: string, format: "pdf" | "docx") => download(`/documents/${id}/${format}`, `document.${format}`),
  sendDocument: (id: string, data: DocumentSendInput) =>
    request<DocumentSendResult>("POST", `/documents/${id}/send`, data),

  // Payroll (salary slips)
  payrollSettings: () => request<{ settings: PayrollSettings }>("GET", "/payroll/settings").then((r) => r.settings),
  updatePayrollSettings: (data: PayrollSettingsInput) =>
    request<{ settings: PayrollSettings }>("PUT", "/payroll/settings", data).then((r) => r.settings),
  salaries: () => request<{ salaries: SalaryRow[] }>("GET", "/payroll/salaries").then((r) => r.salaries),
  setSalary: (userId: string, data: SalaryInput) =>
    request<{ salary: EmployeeSalary }>("PUT", `/payroll/salaries/${userId}`, data).then((r) => r.salary),
  payrollRun: (year: number, month: number) =>
    request<PayrollRun>("GET", `/payroll/run?${new URLSearchParams({ year: String(year), month: String(month) })}`),
  generatePayslip: (userId: string, year: number, month: number) =>
    request<RunRow>("POST", "/payroll/payslips", { userId, year, month }),
  sendPayslip: (id: string, message?: string) =>
    request<PayslipSendResult>("POST", `/payroll/payslips/${id}/send`, message ? { message } : {}),
  deletePayslip: (id: string) => request<void>("DELETE", `/payroll/payslips/${id}`),
  myPayslips: () => request<{ payslips: MyPayslip[] }>("GET", "/payroll/mine").then((r) => r.payslips),
  downloadPayslip: (id: string, format: "pdf" | "docx") => download(`/payroll/payslips/${id}/${format}`, `salary-slip.${format}`),

  downloadDiscussions: (from: string, to: string, layout: DiscussionExportLayout) =>
    download(`/discussions/export?${new URLSearchParams({ from, to, layout })}`, `discussion-points_${from}_to_${to}.xlsx`),
};

/** GETs a file and saves it through the browser. Errors come back as JSON like any other call. */
async function download(path: string, fallbackName: string) {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { credentials: "same-origin", cache: "no-store" });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as ErrorBody;
    const fieldErrors: Record<string, string> = {};
    for (const e of data.errors ?? []) fieldErrors[e.field] ??= e.message;
    throw new ApiError(res.status, data.message ?? "Download failed", fieldErrors);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Only allow same-site relative redirects (prevents open redirects via ?next=). */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard") {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
