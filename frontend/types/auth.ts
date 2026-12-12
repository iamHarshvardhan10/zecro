/** Shapes returned by the backend auth / organization APIs. */

export type Plan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceMonthly: number;
  currency: string;
  /** null = unlimited */
  maxMembers: number | null;
  features: string[];
};

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled";

export type Organization = {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  size: string | null;
  country: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  subscriptionStatus: SubscriptionStatus;
  currentPeriodEnd: string | null;
  createdAt: string;
  plan: Plan;
};

export type SeatUsage = {
  members: number;
  pendingInvites: number;
  used: number;
  maxMembers: number | null;
};

export type OrganizationWithUsage = Organization & { usage: SeatUsage };

export type RoleRef = { id: string; name: string; isSystem?: boolean };

export type Member = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  role: RoleRef;
};

export type Session = {
  user: Member;
  organization: Organization;
  permissions: string[];
};

export type Role = {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  isSystem: boolean;
  memberCount: number;
};

export type PermissionGroup = {
  module: string;
  label: string;
  permissions: { key: string; label: string }[];
};

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export type Invitation = {
  id: string;
  email: string;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  role: RoleRef;
  invitedBy: { id: string; name: string } | null;
};

/** Result of creating/resending an invite. inviteUrl is only present when the email wasn't sent. */
export type InvitationSendResult = {
  invitation: Invitation;
  emailSent: boolean;
  inviteUrl?: string;
};

/** Public view of an invitation, shown on the accept page. */
export type InvitationPreview = {
  email: string;
  expiresAt: string;
  organization: { name: string };
  role: { name: string };
  invitedBy: { name: string } | null;
};
