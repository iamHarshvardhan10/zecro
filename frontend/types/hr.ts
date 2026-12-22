export type Ref = { id: string; name: string };

export type EmploymentType = "full_time" | "part_time" | "intern" | "contract" | "consultant";
export type EmploymentStatus = "probation" | "confirmed" | "notice_period" | "exited";
export type ExitType = "resigned" | "terminated" | "contract_ended" | "retired" | "absconded" | "other";
export type TaskOwner = "hr" | "it" | "manager" | "employee";
export type ChecklistKind = "onboarding" | "offboarding";
export type LetterKind = "offer" | "appointment" | "confirmation" | "relieving" | "experience" | "other";
export type FileCategory = "id_proof" | "address_proof" | "education" | "experience" | "signed_letter" | "photo" | "other";

export type ChecklistProgress = { id: string; done: number; total: number } | null;

export type EmployeeSummary = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  role: string;
  designation: string | null;
  department: string | null;
  dateOfJoining: string | null;
  joiningSoon: boolean;
  manager: Ref | null;
  employeeCode: string | null;
  employmentType: EmploymentType | null;
  status: EmploymentStatus | null;
  probationEndDate: string | null;
  probationOverdue: boolean;
  lastWorkingDay: string | null;
  onboarding: ChecklistProgress;
  offboarding: ChecklistProgress;
  missing: string[];
};

export type ChecklistTask = {
  id: string;
  title: string;
  owner: TaskOwner;
  assignee: Ref | null;
  dueDate: string | null;
  doneAt: string | null;
  doneBy: Ref | null;
  note: string | null;
};

export type Checklist = {
  id: string;
  kind: ChecklistKind;
  userId: string;
  user?: Ref & { designation: string | null };
  anchorDate: string;
  completedAt: string | null;
  createdBy: Ref | null;
  createdAt: string;
  done: number;
  total: number;
  tasks: ChecklistTask[];
};

export type PrivateDetails = {
  pan: string | null;
  bankName: string | null;
  bankAccount: string | null;
  personalEmail: string | null;
  bloodGroup: string | null;
  currentAddress: string | null;
  permanentAddress: string | null;
  aadhaarLast4: string | null;
  uan: string | null;
  esicNumber: string | null;
  ifscCode: string | null;
};

export type EmployeeDetail = EmployeeSummary & {
  canManage: boolean;
  profile: {
    phone: string | null;
    location: string | null;
    dateOfBirth: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    monthsAtCompany: number | null;
  };
  employment: {
    employmentType: EmploymentType | null;
    status: EmploymentStatus | null;
    probationEndDate: string | null;
    confirmationDate: string | null;
    noticePeriodDays: number | null;
    resignationDate: string | null;
    lastWorkingDay: string | null;
    exitType: ExitType | null;
    exitReason: string | null;
    rehireEligible: boolean | null;
  };
  defaults: { probationMonths: number; noticePeriodDays: number };
  private: PrivateDetails | null;
  checklists: Checklist[];
  letters: {
    id: string;
    kind: LetterKind;
    document: { id: string; title: string; status: "draft" | "sent"; lastSentAt: string | null; updatedAt: string };
    createdBy: string | null;
    createdAt: string;
  }[];
  files: EmployeeFile[];
  assets: { id: string; assetTag: string; serialNumber: string | null; item: string; assignedAt: string | null; condition: string }[];
};

export type EmployeeFile = {
  id: string;
  name: string;
  category: FileCategory;
  contentType: string;
  size: number;
  note: string | null;
  createdAt: string;
  uploadedBy: string | null;
};

export type EmployeeUpdate = {
  work?: Partial<{ designation: string | null; department: string | null; dateOfJoining: string | null; reportsToId: string | null }>;
  ids?: { employeeCode?: string | null };
  employment?: Partial<EmployeeDetail["employment"]>;
  private?: Partial<PrivateDetails>;
};

export type TaskTemplate = { title: string; owner: TaskOwner; dueDays: number };

export type HrSettings = {
  probationMonths: number;
  noticePeriodDays: number;
  onboardingTasks: TaskTemplate[];
  offboardingTasks: TaskTemplate[];
  letterTemplates: Partial<Record<LetterKind, string | null>>;
};

type Person = Ref & { designation: string | null; department: string | null };

export type HrDashboard = {
  today: string;
  stats: {
    headcount: number;
    presentToday: number;
    onLeaveToday: number;
    pendingLeaves: number;
    onProbation: number;
    onNotice: number;
    joinedThisMonth: number;
    leftThisMonth: number;
    overdueTasks: number;
  };
  byDepartment: { label: string; value: number }[];
  byType: { label: string; value: number }[];
  onLeaveToday: { id: string; name: string; type: string; halfDay: boolean; until: string }[];
  upcomingJoiners: (Person & { date: string })[];
  leaving: (Person & { date: string | null; overdue: boolean })[];
  probationDue: (Person & { date: string; overdue: boolean })[];
  birthdays: (Person & { date: string; inDays: number })[];
  anniversaries: (Person & { date: string; inDays: number; years: number })[];
  checklists: { id: string; kind: ChecklistKind; user: Ref; anchorDate: string; done: number; total: number; overdue: number }[];
  needsAttention: (Person & { missing: string[] })[];
};
