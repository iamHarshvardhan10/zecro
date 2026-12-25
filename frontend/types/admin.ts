import type { Plan } from "@/types/auth";

export type AdminAccount = { id: string; name: string; email: string };

export type AdminPlan = { id: string; code: string; name: string };
export type OrganizationView = "all" | "new" | "trial_ending" | "trial_ended" | "quiet";
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled";

export type AdminOverview = {
  organizations: { total: number; newWeek: number; newMonth: number; trialEnding: number; trialEnded: number; quiet: number };
  members: { total: number; active: number };
  plans: (AdminPlan & { count: number })[];
  signups: { from: string; count: number }[];
  errorsToday: number;
};

export type AdminOrganization = {
  id: string;
  name: string;
  owner: { name: string; email: string } | null;
  plan: AdminPlan & Pick<Plan, "maxMembers">;
  status: SubscriptionStatus;
  periodEnd: string | null;
  members: number;
  lastLoginAt: string | null;
  createdAt: string;
};

export type AdminOrganizationList = {
  organizations: AdminOrganization[];
  total: number;
  page: number;
  pages: number;
  plans: AdminPlan[];
};

export type AdminOrganizationDetail = AdminOrganization & {
  industry: string | null;
  country: string | null;
  memberList: { id: string; name: string; email: string; role: string; isActive: boolean; lastLoginAt: string | null; createdAt: string }[];
  modules: { label: string; total: number; recent: number }[];
  storage: { label: string; bytes: number }[];
};

export type AdminHealth = {
  services: { label: string; ok: boolean; detail: string }[];
  errors: {
    id: string;
    kind: "server" | "job" | "email";
    source: string;
    error: string;
    location: string | null;
    count: number;
    firstSeenAt: string;
    lastSeenAt: string;
  }[];
};

export type AdminLogEntry = {
  id: string;
  action: "signed_in" | "sign_in_failed" | "opened_organization";
  target: string | null;
  organizationId: string | null;
  ip: string | null;
  createdAt: string;
  admin: { name: string };
};
