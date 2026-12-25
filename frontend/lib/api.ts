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
  HolidayChange,
  HolidayInput,
  HolidayYear,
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
import type {
  AdjustInput,
  Asset,
  AssetCondition,
  AssetCreateInput,
  AssetDetail,
  AssetStatus,
  AssetUpdateInput,
  ImportResult,
  ImportRow,
  InventoryMember,
  InventoryOverview,
  InventorySettings,
  IssueInput,
  Item,
  ItemDetail,
  ItemInput,
  Location,
  LocationInput,
  Movement,
  MovementPage,
  MovementQuery,
  PurchaseOrder,
  PurchaseOrderInput,
  PurchaseOrderStatus,
  ReceiveInput,
  ReceiveLinesInput,
  Supplier,
  SupplierInput,
  TransferInput,
} from "@/types/inventory";
import type {
  Checklist,
  ChecklistKind,
  EmployeeDetail,
  EmployeeFile,
  EmployeeSummary,
  EmployeeUpdate,
  ExitType,
  FileCategory,
  HrDashboard,
  HrSettings,
  LetterKind,
  TaskOwner,
} from "@/types/hr";
import type {
  Activity,
  ActivityInput,
  ClientDetail,
  ClientInput,
  ClientRow,
  ContactInput,
  CrmMember,
  CrmOverview,
  Deal,
  DealDetail,
  DealInput,
  DealResult,
} from "@/types/crm";
import type {
  BulkResult,
  ClientBilling,
  InvoiceDetail,
  InvoiceInput,
  InvoiceItem,
  InvoiceList,
  InvoiceOptions,
  InvoiceSettings,
  PaymentMode,
  PublicInvoice,
  Recurring,
  RecurringInput,
  Statement,
} from "@/types/invoices";
import type {
  Channel,
  ChannelDetail,
  ChannelFile,
  ConnectBootstrap,
  ConnectSettings,
  ConnectStatus,
  ListedMessage,
  Message,
  MessagePage,
} from "@/types/connect";
import type {
  BillInput,
  ClientFinance,
  Expense,
  ExpenseInput,
  ExpenseStatus,
  FileRef,
  FinanceOptions,
  FinanceOverview,
  Ledger,
  MonthRow,
  PaymentMode as FinancePaymentMode,
  ProjectFinance,
  VendorBill,
} from "@/types/finance";
import type { MeetingDetail, MeetingInput, MeetingOptions, MeetingSummary } from "@/types/meet";
import type { AppNotification, NotificationSettings } from "@/types/notifications";
import type { Overview } from "@/types/overview";
import type { ProjectInput, ProjectItem, ProjectList, ProjectMember } from "@/types/projects";
import type {
  ProposalDetail,
  ProposalInput,
  ProposalList,
  ProposalOptions,
  ProposalSection,
  ProposalSettings,
  PublicProposal,
} from "@/types/proposals";
import type { ReportMonths, ReportOptions, ReportResult, ReportSection } from "@/types/reports";
import type { SearchGroup } from "@/types/search";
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

/** Sent on `window` after a task or invoice is changed, so the counts in the sidebar refresh. */
export const COUNTS_CHANGED = "zecroo:counts-changed";

type ErrorBody = { message?: string; errors?: { field: string; message: string }[] };

/** Calls the backend through the Next.js /api rewrite (same origin, cookie sent automatically). */
export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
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

  if (res.ok && method !== "GET" && /^\/(tasks|invoices)/.test(path)) window.dispatchEvent(new Event(COUNTS_CHANGED));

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
  forgotPassword: (email: string) => request<{ message: string }>("POST", "/auth/forgot-password", { email }),
  resetPassword: (token: string, password: string) => request<{ message: string }>("POST", "/auth/reset-password", { token, password }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<Session>("POST", "/auth/change-password", { currentPassword, newPassword }),
  me: () => request<Session>("GET", "/auth/me"),

  // Overview (sections depend on the member's permissions)
  overview: () => request<Overview>("GET", "/overview"),
  /** My open tasks and overdue invoices (0 without the permission). */
  sidebarCounts: () => request<{ tasks: number; invoices: number }>("GET", "/overview/badges"),

  // Search across the modules the member can open
  search: (q: string) => request<{ groups: SearchGroup[] }>("GET", `/search?${new URLSearchParams({ q })}`).then((r) => r.groups),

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

  // Holidays (everyone sees them; hr.manage edits)
  holidays: (year: number) => request<HolidayYear>("GET", `/leaves/holidays?year=${year}`),
  addHolidays: (holidays: HolidayInput[]) => request<HolidayChange>("POST", "/leaves/holidays", { holidays }),
  updateHoliday: (id: string, data: HolidayInput) => request<HolidayChange>("PATCH", `/leaves/holidays/${id}`, data),
  removeHoliday: (id: string) => request<HolidayChange>("DELETE", `/leaves/holidays/${id}`),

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
  projectClients: () =>
    request<{ clients: { id: string; name: string; status: string }[] }>("GET", "/projects/clients").then((r) => r.clients),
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

  // Inventory
  inventoryOverview: () => request<InventoryOverview>("GET", "/inventory/overview"),
  inventoryMembers: () => request<{ members: InventoryMember[] }>("GET", "/inventory/members").then((r) => r.members),
  inventorySettings: () => request<{ settings: InventorySettings }>("GET", "/inventory/settings").then((r) => r.settings),
  updateInventorySettings: (data: Partial<InventorySettings>) =>
    request<{ settings: InventorySettings }>("PUT", "/inventory/settings", data).then((r) => r.settings),

  inventoryLocations: () => request<{ locations: Location[] }>("GET", "/inventory/locations").then((r) => r.locations),
  createLocation: (data: LocationInput) => request<{ location: Location }>("POST", "/inventory/locations", data).then((r) => r.location),
  updateLocation: (id: string, data: Partial<LocationInput>) =>
    request<{ location: Location }>("PATCH", `/inventory/locations/${id}`, data).then((r) => r.location),
  deleteLocation: (id: string) => request<void>("DELETE", `/inventory/locations/${id}`),

  suppliers: () => request<{ suppliers: Supplier[] }>("GET", "/inventory/suppliers").then((r) => r.suppliers),
  createSupplier: (data: SupplierInput) => request<{ supplier: Supplier }>("POST", "/inventory/suppliers", data).then((r) => r.supplier),
  updateSupplier: (id: string, data: Partial<SupplierInput>) =>
    request<{ supplier: Supplier }>("PATCH", `/inventory/suppliers/${id}`, data).then((r) => r.supplier),
  deleteSupplier: (id: string) => request<void>("DELETE", `/inventory/suppliers/${id}`),

  inventoryItems: () => request<{ items: Item[] }>("GET", "/inventory/items").then((r) => r.items),
  inventoryItem: (id: string) => request<{ item: ItemDetail }>("GET", `/inventory/items/${id}`).then((r) => r.item),
  createItem: (data: ItemInput) => request<{ item: ItemDetail }>("POST", "/inventory/items", data).then((r) => r.item),
  updateItem: (id: string, data: ItemInput) => request<{ item: ItemDetail }>("PATCH", `/inventory/items/${id}`, data).then((r) => r.item),
  deleteItem: (id: string) => request<{ archived: boolean }>("DELETE", `/inventory/items/${id}`),
  importItems: (rows: ImportRow[], locationId: string | null, dryRun: boolean) =>
    request<ImportResult>("POST", "/inventory/items/import", { rows, locationId, dryRun }),
  exportItems: () => download("/inventory/items/export", "inventory-items.csv"),

  receiveStock: (data: ReceiveInput) => request<{ movements: Movement[] }>("POST", "/inventory/stock/receive", data),
  issueStock: (data: IssueInput) => request<{ movements: Movement[] }>("POST", "/inventory/stock/issue", data),
  adjustStock: (data: AdjustInput) => request<{ movements: Movement[]; unchanged?: boolean }>("POST", "/inventory/stock/adjust", data),
  transferStock: (data: TransferInput) => request<{ movements: Movement[] }>("POST", "/inventory/stock/transfer", data),
  movements: (q: MovementQuery) => request<MovementPage>("GET", `/inventory/movements?${movementParams(q)}`),
  exportMovements: (q: MovementQuery) => download(`/inventory/movements/export?${movementParams(q)}`, "stock-movements.csv"),

  purchaseOrders: (status?: PurchaseOrderStatus) =>
    request<{ purchaseOrders: PurchaseOrder[] }>("GET", `/inventory/purchase-orders${status ? `?status=${status}` : ""}`).then(
      (r) => r.purchaseOrders,
    ),
  purchaseOrder: (id: string) => request<{ purchaseOrder: PurchaseOrder }>("GET", `/inventory/purchase-orders/${id}`).then((r) => r.purchaseOrder),
  createPurchaseOrder: (data: PurchaseOrderInput) =>
    request<{ purchaseOrder: PurchaseOrder }>("POST", "/inventory/purchase-orders", data).then((r) => r.purchaseOrder),
  updatePurchaseOrder: (id: string, data: Partial<PurchaseOrderInput>) =>
    request<{ purchaseOrder: PurchaseOrder }>("PATCH", `/inventory/purchase-orders/${id}`, data).then((r) => r.purchaseOrder),
  deletePurchaseOrder: (id: string) => request<void>("DELETE", `/inventory/purchase-orders/${id}`),
  cancelPurchaseOrder: (id: string) =>
    request<{ purchaseOrder: PurchaseOrder }>("POST", `/inventory/purchase-orders/${id}/cancel`).then((r) => r.purchaseOrder),
  markPurchaseOrderSent: (id: string) =>
    request<{ purchaseOrder: PurchaseOrder }>("POST", `/inventory/purchase-orders/${id}/mark-sent`).then((r) => r.purchaseOrder),
  receivePurchaseOrder: (id: string, data: ReceiveLinesInput) =>
    request<{ purchaseOrder: PurchaseOrder }>("POST", `/inventory/purchase-orders/${id}/receive`, data).then((r) => r.purchaseOrder),
  sendPurchaseOrder: (id: string, data: { to?: string[]; cc?: string[]; message?: string }) =>
    request<{ delivered: boolean; message: string; purchaseOrder: PurchaseOrder }>("POST", `/inventory/purchase-orders/${id}/send`, data),
  downloadPurchaseOrder: (id: string) => download(`/inventory/purchase-orders/${id}/pdf`, "purchase-order.pdf"),

  myAssets: () => request<{ assets: Asset[] }>("GET", "/inventory/assets/mine").then((r) => r.assets),
  assets: () => request<{ assets: Asset[] }>("GET", "/inventory/assets").then((r) => r.assets),
  asset: (id: string) => request<{ asset: AssetDetail }>("GET", `/inventory/assets/${id}`).then((r) => r.asset),
  createAssets: (data: AssetCreateInput) => request<{ assets: Asset[] }>("POST", "/inventory/assets", data).then((r) => r.assets),
  updateAsset: (id: string, data: AssetUpdateInput) =>
    request<{ asset: AssetDetail }>("PATCH", `/inventory/assets/${id}`, data).then((r) => r.asset),
  deleteAsset: (id: string) => request<void>("DELETE", `/inventory/assets/${id}`),
  assignAsset: (id: string, data: { userId: string; dueBackAt?: string | null; condition?: AssetCondition; note?: string | null }) =>
    request<{ asset: AssetDetail }>("POST", `/inventory/assets/${id}/assign`, data).then((r) => r.asset),
  returnAsset: (id: string, data: { condition: AssetCondition; locationId?: string | null; note?: string | null }) =>
    request<{ asset: AssetDetail }>("POST", `/inventory/assets/${id}/return`, data).then((r) => r.asset),
  setAssetStatus: (id: string, data: { status: Exclude<AssetStatus, "assigned">; condition?: AssetCondition; note?: string | null }) =>
    request<{ asset: AssetDetail }>("POST", `/inventory/assets/${id}/status`, data).then((r) => r.asset),
  addAssetNote: (id: string, note: string) =>
    request<{ asset: AssetDetail }>("POST", `/inventory/assets/${id}/notes`, { note }).then((r) => r.asset),

  // People (HR)
  hrDashboard: () => request<HrDashboard>("GET", "/hr/dashboard"),
  hrSettings: () => request<{ settings: HrSettings }>("GET", "/hr/settings").then((r) => r.settings),
  updateHrSettings: (data: Partial<HrSettings>) => request<{ settings: HrSettings }>("PUT", "/hr/settings", data).then((r) => r.settings),
  hrLetterFields: () => request<{ fields: { key: string; label: string }[] }>("GET", "/hr/letter-fields").then((r) => r.fields),
  hrEmployees: () => request<{ employees: EmployeeSummary[] }>("GET", "/hr/employees").then((r) => r.employees),
  hrEmployee: (id: string) => request<{ employee: EmployeeDetail }>("GET", `/hr/employees/${id}`).then((r) => r.employee),
  updateHrEmployee: (id: string, data: EmployeeUpdate) =>
    request<{ employee: EmployeeDetail }>("PATCH", `/hr/employees/${id}`, data).then((r) => r.employee),
  confirmEmployee: (id: string, confirmationDate: string) =>
    request<{ employee: EmployeeDetail }>("POST", `/hr/employees/${id}/confirm`, { confirmationDate }).then((r) => r.employee),
  startExit: (
    id: string,
    data: { exitType: ExitType; resignationDate: string; lastWorkingDay: string; exitReason?: string | null; startChecklist: boolean },
  ) => request<{ employee: EmployeeDetail }>("POST", `/hr/employees/${id}/exit`, data).then((r) => r.employee),
  withdrawExit: (id: string) => request<{ employee: EmployeeDetail }>("POST", `/hr/employees/${id}/exit/withdraw`).then((r) => r.employee),
  completeExit: (id: string, data: { rehireEligible: boolean | null; deactivate: boolean }) =>
    request<{ employee: EmployeeDetail }>("POST", `/hr/employees/${id}/exit/complete`, data).then((r) => r.employee),

  hrChecklists: (kind?: ChecklistKind, status: "open" | "done" | "all" = "open") =>
    request<{ checklists: Checklist[] }>("GET", `/hr/checklists?${new URLSearchParams({ ...(kind ? { kind } : {}), status })}`).then(
      (r) => r.checklists,
    ),
  startChecklist: (userId: string, kind: ChecklistKind) =>
    request<{ checklist: Checklist }>("POST", "/hr/checklists", { userId, kind }).then((r) => r.checklist),
  deleteChecklist: (id: string) => request<void>("DELETE", `/hr/checklists/${id}`),
  addChecklistTask: (id: string, data: { title: string; owner: TaskOwner; assigneeId?: string | null; dueDate?: string | null }) =>
    request<{ checklist: Checklist }>("POST", `/hr/checklists/${id}/tasks`, data).then((r) => r.checklist),
  updateChecklistTask: (id: string, data: { done?: boolean; title?: string; assigneeId?: string | null; dueDate?: string | null; note?: string | null }) =>
    request<{ checklist: Checklist }>("PATCH", `/hr/tasks/${id}`, data).then((r) => r.checklist),
  deleteChecklistTask: (id: string) => request<{ checklist: Checklist }>("DELETE", `/hr/tasks/${id}`).then((r) => r.checklist),

  generateLetter: (userId: string, kind: LetterKind, templateId?: string | null) =>
    request<{ id: string; documentId: string; unfilled: string[] }>("POST", `/hr/employees/${userId}/letters`, { kind, templateId }),
  deleteLetter: (id: string) => request<void>("DELETE", `/hr/letters/${id}`),
  uploadEmployeeFile: (userId: string, file: File, category: FileCategory, note?: string) =>
    uploadRaw<{ file: EmployeeFile }>(
      `/hr/employees/${userId}/files?${new URLSearchParams({ name: file.name, category, ...(note ? { note } : {}) })}`,
      file,
    ).then((r) => r.file),
  downloadEmployeeFile: (id: string, name: string) => download(`/hr/files/${id}`, name),
  deleteEmployeeFile: (id: string) => request<void>("DELETE", `/hr/files/${id}`),

  // CRM
  crmOverview: () => request<CrmOverview>("GET", "/crm/overview"),
  crmMembers: () => request<{ members: CrmMember[] }>("GET", "/crm/members").then((r) => r.members),
  clients: () => request<{ clients: ClientRow[] }>("GET", "/crm/clients").then((r) => r.clients),
  client: (id: string) => request<{ client: ClientDetail }>("GET", `/crm/clients/${id}`).then((r) => r.client),
  createClient: (data: ClientInput) => request<{ client: ClientDetail }>("POST", "/crm/clients", data).then((r) => r.client),
  updateClient: (id: string, data: ClientInput) => request<{ client: ClientDetail }>("PATCH", `/crm/clients/${id}`, data).then((r) => r.client),
  deleteClient: (id: string) => request<void>("DELETE", `/crm/clients/${id}`),
  addContact: (clientId: string, data: ContactInput) =>
    request<{ client: ClientDetail }>("POST", `/crm/clients/${clientId}/contacts`, data).then((r) => r.client),
  updateContact: (id: string, data: Partial<ContactInput>) =>
    request<{ client: ClientDetail }>("PATCH", `/crm/contacts/${id}`, data).then((r) => r.client),
  deleteContact: (id: string) => request<{ client: ClientDetail }>("DELETE", `/crm/contacts/${id}`).then((r) => r.client),
  deals: (closedDays = 90) => request<{ deals: Deal[] }>("GET", `/crm/deals?closedDays=${closedDays}`).then((r) => r.deals),
  deal: (id: string) => request<{ deal: DealDetail }>("GET", `/crm/deals/${id}`).then((r) => r.deal),
  createDeal: (data: DealInput) => request<DealResult>("POST", "/crm/deals", data),
  updateDeal: (id: string, data: DealInput) => request<DealResult>("PATCH", `/crm/deals/${id}`, data),
  deleteDeal: (id: string) => request<void>("DELETE", `/crm/deals/${id}`),
  crmActivities: (q: { clientId?: string; dealId?: string; followUps?: boolean; mine?: boolean }) =>
    request<{ activities: Activity[] }>(
      "GET",
      `/crm/activities?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== false).map(([k, v]) => [k, String(v)]))}`,
    ).then((r) => r.activities),
  createActivity: (data: ActivityInput) => request<{ activity: Activity }>("POST", "/crm/activities", data).then((r) => r.activity),
  updateActivity: (id: string, data: { subject?: string; body?: string | null; dueAt?: string | null; assigneeId?: string | null; done?: boolean }) =>
    request<{ activity: Activity }>("PATCH", `/crm/activities/${id}`, data).then((r) => r.activity),
  deleteActivity: (id: string) => request<void>("DELETE", `/crm/activities/${id}`),

  // Proposals
  proposals: () => request<ProposalList>("GET", "/proposals"),
  proposalOptions: () => request<ProposalOptions>("GET", "/proposals/options"),
  proposal: (id: string) => request<{ proposal: ProposalDetail }>("GET", `/proposals/${id}`).then((r) => r.proposal),
  createProposal: (data: ProposalInput) => request<{ proposal: ProposalDetail }>("POST", "/proposals", data).then((r) => r.proposal),
  updateProposal: (id: string, data: ProposalInput) =>
    request<{ proposal: ProposalDetail }>("PATCH", `/proposals/${id}`, data).then((r) => r.proposal),
  deleteProposal: (id: string) => request<void>("DELETE", `/proposals/${id}`),
  reviseProposal: (id: string) => request<{ proposal: ProposalDetail }>("POST", `/proposals/${id}/revise`).then((r) => r.proposal),
  sendProposal: (id: string, data: { to: string[]; cc?: string[]; subject?: string | null; message?: string }) =>
    request<{ delivered: boolean; message: string; proposal: ProposalDetail }>("POST", `/proposals/${id}/send`, data),
  markProposalSent: (id: string) => request<{ proposal: ProposalDetail }>("POST", `/proposals/${id}/mark-sent`).then((r) => r.proposal),
  recordProposalOutcome: (id: string, data: { outcome: "accepted" | "declined"; name?: string | null; reason?: string | null }) =>
    request<{ proposal: ProposalDetail }>("POST", `/proposals/${id}/outcome`, data).then((r) => r.proposal),
  proposalSettings: () => request<{ settings: ProposalSettings }>("GET", "/proposals/settings").then((r) => r.settings),
  updateProposalSettings: (data: Partial<ProposalSettings>) =>
    request<{ settings: ProposalSettings }>("PUT", "/proposals/settings", data).then((r) => r.settings),
  proposalSections: () => request<{ sections: ProposalSection[] }>("GET", "/proposals/sections").then((r) => r.sections),
  createProposalSection: (data: { title: string; content: string }) =>
    request<{ section: ProposalSection }>("POST", "/proposals/sections", data).then((r) => r.section),
  updateProposalSection: (id: string, data: { title?: string; content?: string }) =>
    request<{ section: ProposalSection }>("PATCH", `/proposals/sections/${id}`, data).then((r) => r.section),
  deleteProposalSection: (id: string) => request<void>("DELETE", `/proposals/sections/${id}`),

  // A proposal's client link (no sign-in)
  publicProposal: (token: string, preview = false) =>
    request<PublicProposal>("GET", `/public/proposals/${encodeURIComponent(token)}${preview ? "?preview=1" : ""}`),
  acceptPublicProposal: (token: string, data: { name: string; email?: string | null; agree: true }) =>
    request<PublicProposal>("POST", `/public/proposals/${encodeURIComponent(token)}/accept`, data),
  declinePublicProposal: (token: string, reason: string | null) =>
    request<PublicProposal>("POST", `/public/proposals/${encodeURIComponent(token)}/decline`, { reason }),
  publicProposalPdfUrl: (token: string) => `/api/public/proposals/${encodeURIComponent(token)}/pdf`,

  // Invoices
  invoices: (clientId?: string) => request<InvoiceList>("GET", `/invoices${clientId ? `?clientId=${clientId}` : ""}`),
  invoiceOptions: () => request<InvoiceOptions>("GET", "/invoices/options"),
  invoice: (id: string) => request<{ invoice: InvoiceDetail }>("GET", `/invoices/${id}`).then((r) => r.invoice),
  createInvoice: (data: InvoiceInput) => request<{ invoice: InvoiceDetail }>("POST", "/invoices", data).then((r) => r.invoice),
  updateInvoice: (id: string, data: InvoiceInput) => request<{ invoice: InvoiceDetail }>("PATCH", `/invoices/${id}`, data).then((r) => r.invoice),
  deleteInvoice: (id: string) => request<void>("DELETE", `/invoices/${id}`),
  sendInvoice: (id: string, data: { to?: string[]; cc?: string[]; message?: string }) =>
    request<{ delivered: boolean; message: string; invoice: InvoiceDetail }>("POST", `/invoices/${id}/send`, data),
  markInvoiceSent: (id: string) => request<{ invoice: InvoiceDetail }>("POST", `/invoices/${id}/mark-sent`).then((r) => r.invoice),
  downloadInvoice: (id: string) => download(`/invoices/${id}/pdf`, "invoice.pdf"),
  addInvoicePayment: (id: string, data: { date?: string; amount: number; tds?: number; mode: PaymentMode; reference?: string | null; note?: string | null }) =>
    request<{ invoice: InvoiceDetail }>("POST", `/invoices/${id}/payments`, data).then((r) => r.invoice),
  deleteInvoicePayment: (paymentId: string) => request<{ invoice: InvoiceDetail }>("DELETE", `/invoices/payments/${paymentId}`).then((r) => r.invoice),
  createCreditNote: (id: string, data: { reason: string; full: boolean; items?: InvoiceItem[]; date?: string }) =>
    request<{ invoice: InvoiceDetail }>("POST", `/invoices/${id}/credit-notes`, data).then((r) => r.invoice),
  downloadCreditNote: (id: string) => download(`/invoices/credit-notes/${id}/pdf`, "credit-note.pdf"),
  invoiceFromProposal: (proposalId: string, percent: number) =>
    request<{ invoice: InvoiceDetail }>("POST", "/invoices/from-proposal", { proposalId, percent }).then((r) => r.invoice),
  bulkCreateInvoices: (data: { clientIds: string[]; items: InvoiceItem[]; issueDate?: string; dueDays?: number; title?: string | null; notes?: string | null }) =>
    request<{ created: number; ids: string[] }>("POST", "/invoices/bulk", data),
  bulkSendInvoices: (ids: string[], markOnly = false) => request<BulkResult>("POST", "/invoices/bulk/send", { ids, markOnly }),
  invoiceSettings: () => request<{ settings: InvoiceSettings; states: string[] }>("GET", "/invoices/settings"),
  updateInvoiceSettings: (data: Partial<InvoiceSettings>) =>
    request<{ settings: InvoiceSettings }>("PUT", "/invoices/settings", data).then((r) => r.settings),
  billingClients: () => request<{ clients: ClientBilling[] }>("GET", "/invoices/clients").then((r) => r.clients),
  statement: (clientId: string, from?: string, to?: string) =>
    request<Statement>("GET", `/invoices/statements/${clientId}?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) })}`),
  downloadStatement: (clientId: string) => download(`/invoices/statements/${clientId}/pdf`, "statement.pdf"),
  sendStatement: (clientId: string, data: { to?: string[]; message?: string }) =>
    request<{ delivered: boolean; message: string }>("POST", `/invoices/statements/${clientId}/send`, data),
  recurringInvoices: () => request<{ recurring: Recurring[] }>("GET", "/invoices/recurring").then((r) => r.recurring),
  createRecurring: (data: RecurringInput) => request<{ recurring: Recurring }>("POST", "/invoices/recurring", data).then((r) => r.recurring),
  updateRecurring: (id: string, data: RecurringInput) =>
    request<{ recurring: Recurring }>("PATCH", `/invoices/recurring/${id}`, data).then((r) => r.recurring),
  deleteRecurring: (id: string) => request<void>("DELETE", `/invoices/recurring/${id}`),
  runRecurring: (id: string) => request<{ invoiceId: string | null; recurring: Recurring }>("POST", `/invoices/recurring/${id}/run`),

  // An invoice's client link (no sign-in)
  publicInvoice: (token: string, preview = false) =>
    request<PublicInvoice>("GET", `/public/invoices/${encodeURIComponent(token)}${preview ? "?preview=1" : ""}`),
  publicInvoicePdfUrl: (token: string) => `/api/public/invoices/${encodeURIComponent(token)}/pdf`,

  // Notifications: the bell menu, settings, and this browser's push subscription (lib/push.ts)
  notifications: () => request<{ notifications: AppNotification[]; unread: number }>("GET", "/notifications"),
  markNotificationsRead: (id?: string) => request<void>("POST", "/notifications/read", { id }),
  notificationSettings: () =>
    request<{ settings: NotificationSettings }>("GET", "/notifications/settings").then((r) => r.settings),
  updateNotificationSettings: (data: Partial<Pick<NotificationSettings, "mutedKinds"> & { timeZone: string }>) =>
    request<{ settings: NotificationSettings }>("PUT", "/notifications/settings", data).then((r) => r.settings),
  subscribePush: (data: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    request<void>("POST", "/notifications/subscriptions", data),
  unsubscribePush: (endpoint: string) => request<void>("DELETE", "/notifications/subscriptions", { endpoint }),
  testNotification: () => request<{ sent: number }>("POST", "/notifications/test"),

  // Zecroo Connect (team chat). Live updates come from EventSource("/api/connect/events").
  connectBootstrap: () => request<ConnectBootstrap>("GET", "/connect/bootstrap"),
  connectUnread: () => request<{ enabled: boolean; unread: number; mentions: number; dnd: boolean }>("GET", "/connect/unread"),
  connectSettings: () => request<{ settings: ConnectSettings }>("GET", "/connect/settings").then((r) => r.settings),
  updateConnectSettings: (data: Partial<Pick<ConnectSettings, "enabled" | "membersCanCreate" | "updatesChannelId" | "updateEvents">>) =>
    request<{ settings: ConnectSettings }>("PUT", "/connect/settings", data).then((r) => r.settings),
  browseChannels: (archived = false) =>
    request<{ channels: Channel[] }>("GET", `/connect/channels${archived ? "?archived=true" : ""}`).then((r) => r.channels),
  createChannel: (data: { name: string; kind: "public" | "private"; topic?: string; description?: string; memberIds?: string[] }) =>
    request<{ channel: ChannelDetail }>("POST", "/connect/channels", data).then((r) => r.channel),
  openDirect: (userIds: string[]) =>
    request<{ channel: ChannelDetail }>("POST", "/connect/direct", { userIds }).then((r) => r.channel),
  channel: (id: string) => request<{ channel: ChannelDetail }>("GET", `/connect/channels/${id}`).then((r) => r.channel),
  updateChannel: (id: string, data: { name?: string; topic?: string | null; description?: string | null; kind?: "public" | "private" }) =>
    request<{ channel: ChannelDetail }>("PATCH", `/connect/channels/${id}`, data).then((r) => r.channel),
  archiveChannel: (id: string, archived: boolean) =>
    request<{ channel: ChannelDetail }>("POST", `/connect/channels/${id}/archive`, { archived }).then((r) => r.channel),
  deleteChannel: (id: string) => request<void>("DELETE", `/connect/channels/${id}`),
  joinChannel: (id: string) => request<{ channel: ChannelDetail }>("POST", `/connect/channels/${id}/join`).then((r) => r.channel),
  leaveChannel: (id: string) => request<void>("POST", `/connect/channels/${id}/leave`),
  addChannelMembers: (id: string, userIds: string[]) =>
    request<{ channel: ChannelDetail }>("POST", `/connect/channels/${id}/members`, { userIds }).then((r) => r.channel),
  removeChannelMember: (id: string, userId: string) => request<unknown>("DELETE", `/connect/channels/${id}/members/${userId}`),
  setChannelAdmin: (id: string, userId: string, isAdmin: boolean) =>
    request<{ channel: ChannelDetail }>("PUT", `/connect/channels/${id}/members/${userId}/admin`, { isAdmin }).then((r) => r.channel),
  updateMembership: (id: string, data: { muted?: boolean; starred?: boolean }) => request<unknown>("PATCH", `/connect/channels/${id}/me`, data),
  markChannelRead: (id: string) => request<{ lastReadAt: string | null }>("POST", `/connect/channels/${id}/read`),
  sendTyping: (id: string, parentId: string | null) => request<void>("POST", `/connect/channels/${id}/typing`, { parentId }),
  channelMessages: (id: string, q: { before?: string; after?: string; around?: string; limit?: number } = {}) =>
    request<MessagePage>(
      "GET",
      `/connect/channels/${id}/messages?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))}`,
    ),
  postMessage: (id: string, data: { body: string; parentId?: string | null; alsoInChannel?: boolean; attachmentIds?: string[] }) =>
    request<{ message: Message }>("POST", `/connect/channels/${id}/messages`, data).then((r) => r.message),
  channelPins: (id: string) => request<{ messages: ListedMessage[] }>("GET", `/connect/channels/${id}/pins`).then((r) => r.messages),
  channelFiles: (id: string) => request<{ files: ChannelFile[] }>("GET", `/connect/channels/${id}/files`).then((r) => r.files),
  thread: (messageId: string) => request<{ parent: Message; replies: Message[] }>("GET", `/connect/messages/${messageId}/thread`),
  editMessage: (id: string, body: string) => request<unknown>("PATCH", `/connect/messages/${id}`, { body }),
  deleteMessage: (id: string) => request<void>("DELETE", `/connect/messages/${id}`),
  toggleReaction: (id: string, emoji: string) => request<unknown>("POST", `/connect/messages/${id}/reactions`, { emoji }),
  pinMessage: (id: string, pinned: boolean) => request<unknown>("POST", `/connect/messages/${id}/pin`, { pinned }),
  saveMessage: (id: string, saved: boolean) => request<{ saved: boolean }>("POST", `/connect/messages/${id}/save`, { saved }),
  savedMessages: () => request<{ messages: ListedMessage[] }>("GET", "/connect/saved").then((r) => r.messages),
  connectActivity: () => request<{ messages: ListedMessage[] }>("GET", "/connect/activity").then((r) => r.messages),
  connectSearch: (q: { q: string; channelId?: string; userId?: string }) =>
    request<{ messages: ListedMessage[]; channels: { id: string; name: string; kind: "public" | "private"; topic: string | null; archivedAt: string | null }[] }>(
      "GET",
      `/connect/search?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][])}`,
    ),
  uploadConnectFile: (file: File) =>
    uploadRaw<{ file: { id: string; name: string; contentType: string; size: number } }>(
      `/connect/files?${new URLSearchParams({ name: file.name || "file" })}`,
      file,
    ).then((r) => r.file),
  connectFileUrl: (id: string, download = false) => `/api/connect/files/${id}${download ? "?download=1" : ""}`,
  // Reports
  reportOptions: () => request<ReportOptions>("GET", "/reports"),
  report: (section: ReportSection, months: ReportMonths) => request<ReportResult>("GET", `/reports/${section}?${qs(months)}`),
  reportDownloadUrl: (key: string, months: ReportMonths) => `/api/reports/download/${key}?${qs(months)}`,
  // Finance
  financeOptions: () => request<FinanceOptions>("GET", "/finance/options"),
  financeOverview: (from?: string, to?: string) => request<FinanceOverview>("GET", `/finance/overview?${qs({ from, to })}`),
  financeLedger: (from?: string, to?: string) => request<Ledger>("GET", `/finance/ledger?${qs({ from, to })}`),
  financeLedgerCsvUrl: (from?: string, to?: string) => `/api/finance/ledger.csv?${qs({ from, to })}`,
  financeMonthly: () => request<{ months: MonthRow[] }>("GET", "/finance/monthly").then((r) => r.months),
  projectFinance: (id: string) => request<ProjectFinance>("GET", `/finance/projects/${id}`),
  clientFinance: (id: string) => request<ClientFinance>("GET", `/finance/clients/${id}`),
  setProjectBudget: (id: string, budget: number) => request<{ budget: number }>("PUT", `/finance/projects/${id}/budget`, { budget }),
  expenses: (q: { mine?: boolean; status?: ExpenseStatus; kind?: "company" | "claim"; clientId?: string; projectId?: string; category?: string; from?: string; to?: string; q?: string } = {}) =>
    request<{ expenses: Expense[] }>("GET", `/finance/expenses?${qs(q)}`).then((r) => r.expenses),
  expensesCsvUrl: (q: Record<string, string | undefined> = {}) => `/api/finance/expenses.csv?${qs(q)}`,
  createExpense: (data: ExpenseInput) => request<{ expense: Expense }>("POST", "/finance/expenses", data).then((r) => r.expense),
  updateExpense: (id: string, data: Partial<ExpenseInput>) => request<{ expense: Expense }>("PATCH", `/finance/expenses/${id}`, data).then((r) => r.expense),
  deleteExpense: (id: string) => request<void>("DELETE", `/finance/expenses/${id}`),
  reviewExpense: (id: string, decision: "approved" | "rejected", note?: string | null) =>
    request<{ expense: Expense }>("POST", `/finance/expenses/${id}/review`, { decision, note }).then((r) => r.expense),
  reimburseExpense: (id: string, paymentMode?: FinancePaymentMode | null, reference?: string | null) =>
    request<{ expense: Expense }>("POST", `/finance/expenses/${id}/reimburse`, { paymentMode, reference }).then((r) => r.expense),
  uploadReceipt: (expenseId: string, file: File) =>
    uploadRaw<{ receipt: FileRef }>(`/finance/expenses/${expenseId}/receipts?${new URLSearchParams({ name: file.name })}`, file).then((r) => r.receipt),
  receiptUrl: (id: string) => `/api/finance/receipts/${id}`,
  deleteReceipt: (id: string) => request<void>("DELETE", `/finance/receipts/${id}`),
  bills: (q: { status?: string; clientId?: string; projectId?: string; supplierId?: string; q?: string } = {}) =>
    request<{ bills: VendorBill[] }>("GET", `/finance/bills?${qs(q)}`).then((r) => r.bills),
  billsCsvUrl: (q: Record<string, string | undefined> = {}) => `/api/finance/bills.csv?${qs(q)}`,
  bill: (id: string) => request<{ bill: VendorBill }>("GET", `/finance/bills/${id}`).then((r) => r.bill),
  createBill: (data: BillInput) => request<{ bill: VendorBill }>("POST", "/finance/bills", data).then((r) => r.bill),
  updateBill: (id: string, data: Partial<BillInput>) => request<{ bill: VendorBill }>("PATCH", `/finance/bills/${id}`, data).then((r) => r.bill),
  cancelBill: (id: string) => request<{ bill: VendorBill }>("POST", `/finance/bills/${id}/cancel`).then((r) => r.bill),
  deleteBill: (id: string) => request<void>("DELETE", `/finance/bills/${id}`),
  addBillPayment: (id: string, data: { date: string; amount: number; tds?: number; mode: FinancePaymentMode; reference?: string | null; note?: string | null }) =>
    request<{ bill: VendorBill }>("POST", `/finance/bills/${id}/payments`, data).then((r) => r.bill),
  deleteBillPayment: (paymentId: string) => request<{ bill: VendorBill }>("DELETE", `/finance/bill-payments/${paymentId}`).then((r) => r.bill),
  uploadBillFile: (billId: string, file: File) =>
    uploadRaw<{ file: FileRef }>(`/finance/bills/${billId}/files?${new URLSearchParams({ name: file.name })}`, file).then((r) => r.file),
  billFileUrl: (id: string) => `/api/finance/bill-files/${id}`,
  deleteBillFile: (id: string) => request<void>("DELETE", `/finance/bill-files/${id}`),
  budgets: () => request<{ budgets: { key: string; label: string; monthlyLimit: number | null }[] }>("GET", "/finance/budgets").then((r) => r.budgets),
  setBudgets: (budgets: { category: string; monthlyLimit: number | null }[]) =>
    request<{ budgets: { key: string; label: string; monthlyLimit: number | null }[] }>("PUT", "/finance/budgets", { budgets }).then((r) => r.budgets),
  billToClient: (data: { expenseIds: string[]; billIds: string[]; markupPct: number; gstRate: number }) =>
    request<{ invoice: { id: string } }>("POST", "/finance/bill-to-client", data).then((r) => r.invoice),

  // Zecroo Meet (team side). The room itself talks to /api/public/meet (components/meet/roomApi.ts).
  meetings: (q: { filter?: "upcoming" | "past" | "recorded" | "all"; clientId?: string; q?: string } = {}) =>
    request<{ meetings: MeetingSummary[] }>(
      "GET",
      `/meetings?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][])}`,
    ).then((r) => r.meetings),
  meetingOptions: () => request<MeetingOptions>("GET", "/meetings/options"),
  meeting: (id: string) => request<{ meeting: MeetingDetail }>("GET", `/meetings/${id}`).then((r) => r.meeting),
  createMeeting: (data: MeetingInput) => request<{ meeting: MeetingDetail; emailed: number }>("POST", "/meetings", data),
  updateMeeting: (id: string, data: Partial<MeetingInput> & { notifyInvitees?: boolean }) =>
    request<{ meeting: MeetingDetail; emailed: number }>("PATCH", `/meetings/${id}`, data),
  addMeetingInvitees: (id: string, data: { memberIds?: string[]; guests?: { email: string; name?: string | null }[]; sendInvites?: boolean }) =>
    request<{ meeting: MeetingDetail; emailed: number }>("POST", `/meetings/${id}/invitees`, data),
  removeMeetingInvitee: (id: string, inviteeId: string) =>
    request<{ meeting: MeetingDetail }>("DELETE", `/meetings/${id}/invitees/${inviteeId}`).then((r) => r.meeting),
  resendMeetingInvites: (id: string) => request<{ emailed: number }>("POST", `/meetings/${id}/resend`),
  cancelMeeting: (id: string, notify: boolean) =>
    request<{ meeting: MeetingDetail }>("POST", `/meetings/${id}/cancel`, { notify }).then((r) => r.meeting),
  deleteMeeting: (id: string) => request<void>("DELETE", `/meetings/${id}`),
  saveMeetingNotes: (id: string, notes: string) => request<{ notes: string | null }>("PUT", `/meetings/${id}/notes`, { notes }),
  meetingTranscriptUrl: (id: string) => `/api/meetings/${id}/transcript.txt`,
  deleteMeetingRecording: (recordingId: string) => request<void>("DELETE", `/meetings/recordings/${recordingId}`),
  startMeetingRecording: (id: string) => request<{ id: string }>("POST", `/meetings/${id}/recordings`),
  finishMeetingRecording: (id: string, recordingId: string, durationSeconds: number) =>
    request<{ status: string }>("POST", `/meetings/${id}/recordings/${recordingId}/finish`, { durationSeconds }),

  setConnectStatus: (data: { statusEmoji?: string | null; statusText?: string | null; statusUntil?: string | null; dndUntil?: string | null }) =>
    request<{ status: ConnectStatus }>("PUT", "/connect/me/status", data).then((r) => r.status),
};

/** Query string from defined, non-empty values. */
function qs(q: Record<string, string | number | boolean | undefined | null>) {
  return new URLSearchParams(
    Object.entries(q)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => [k, String(v)]),
  ).toString();
}

/** POSTs a file as the raw request body (its type in X-File-Type), for uploads over the JSON size limit. */
async function uploadRaw<T>(path: string, file: File): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/octet-stream", "X-File-Type": file.type || "application/octet-stream" },
      body: file,
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & ErrorBody;
  if (!res.ok) throw new ApiError(res.status, data.message ?? (res.status === 413 ? "The file is too large (10 MB at most)" : "Upload failed"));
  return data;
}

const movementParams = (q: MovementQuery) =>
  new URLSearchParams(
    Object.entries(q)
      .filter(([, v]) => v !== undefined && v !== "")
      .map(([k, v]) => [k, String(v)]),
  );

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
