export type Ref = { id: string; name: string };

export type ClientStatus = "active" | "inactive" | "churned";
export type DealStage = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";
export type ActivityType = "call" | "meeting" | "email" | "note" | "task";

export type Contact = {
  id: string;
  name: string;
  designation: string | null;
  email: string | null;
  phone: string | null;
  isPrimary: boolean;
  notes: string | null;
};
export type ContactInput = Partial<Omit<Contact, "id">> & { name: string };

type ClientFields = {
  id: string;
  name: string;
  legalName: string | null;
  industry: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  gstin: string | null;
  billingAddress: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  source: string | null;
  notes: string | null;
  status: ClientStatus;
  owner: Ref | null;
  createdAt: string;
  updatedAt: string;
};

export type ClientRow = ClientFields & {
  primaryContact: Contact | null;
  wonValue: number;
  openValue: number;
  openDeals: number;
  projects: { total: number; active: number };
  lastActivityAt: string | null;
};

export type ClientDetail = ClientFields & {
  contacts: Contact[];
  deals: Deal[];
  projects: { id: string; name: string; status: "planning" | "active" | "on_hold" | "completed"; progress: number; dueDate: string | null; lead: Ref | null }[];
  stats: { wonValue: number; openValue: number };
  activities: Activity[];
};

export type ClientInput = Partial<Omit<ClientFields, "id" | "owner" | "createdAt" | "updatedAt">> & {
  ownerId?: string | null;
  contact?: Omit<ContactInput, "isPrimary"> | null;
};

export type Deal = {
  id: string;
  title: string;
  company: string | null;
  client: Ref | null;
  contact: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  value: number;
  stage: DealStage;
  probability: number;
  expectedClose: string | null;
  overdueClose: boolean;
  source: string | null;
  notes: string | null;
  lostReason: string | null;
  closedAt: string | null;
  owner: Ref | null;
  projects: Ref[];
  nextFollowUp: string | null;
  createdAt: string;
  updatedAt: string;
};
export type DealDetail = Deal & { activities: Activity[] };
export type DealResult = { deal: DealDetail; clientCreated: boolean };

export type DealInput = Partial<{
  title: string;
  clientId: string | null;
  company: string | null;
  contact: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  value: number;
  stage: DealStage;
  probability: number;
  expectedClose: string | null;
  source: string | null;
  notes: string | null;
  lostReason: string | null;
  ownerId: string | null;
}>;

export type Activity = {
  id: string;
  type: ActivityType;
  subject: string;
  body: string | null;
  client: Ref | null;
  deal: { id: string; title: string } | null;
  dueAt: string | null;
  doneAt: string | null;
  overdue: boolean;
  assignee: Ref | null;
  createdBy: Ref | null;
  createdAt: string;
};
export type ActivityInput = {
  type: ActivityType;
  subject: string;
  body?: string | null;
  clientId?: string | null;
  dealId?: string | null;
  dueAt?: string | null;
  assigneeId?: string | null;
};

export type CrmOverview = {
  activeClients: number;
  openDeals: number;
  pipelineValue: number;
  weightedValue: number;
  wonThisMonth: number;
  winRate: number | null;
  myFollowUps: { due: number; total: number };
  seesAll: boolean;
};

export type CrmMember = { id: string; name: string; designation: string | null };
