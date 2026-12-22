import type { PageSettings } from "./documents";

export type Ref = { id: string; name: string };
export type ProposalStatus = "draft" | "sent" | "viewed" | "accepted" | "declined" | "expired";

export type ProposalItem = {
  description: string;
  details?: string | null;
  quantity: number;
  unit?: string | null;
  rate: number;
  gstRate: number;
  discountPct: number;
};

export type PricedLine = ProposalItem & { base: number; discount: number; taxable: number; tax: number; total: number };

export type Pricing = {
  lines: PricedLine[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  taxByRate: { rate: number; amount: number }[];
  total: number;
};

export type ProposalSummary = {
  id: string;
  number: string;
  title: string;
  status: ProposalStatus;
  client: Ref | null;
  deal: { id: string; title: string; stage: string } | null;
  company: string | null;
  recipientName: string | null;
  recipientEmail: string | null;
  owner: Ref | null;
  value: number;
  validUntil: string | null;
  version: number;
  sentAt: string | null;
  firstViewedAt: string | null;
  lastViewedAt: string | null;
  viewCount: number;
  respondedAt: string | null;
  updatedAt: string;
};

export type ProposalDetail = ProposalSummary & {
  template: Ref | null;
  link: string;
  acceptedName: string | null;
  acceptedEmail: string | null;
  acceptedVersion: number | null;
  declineReason: string | null;
  latest:
    | (Pricing & {
        version: number;
        documentId: string;
        items: ProposalItem[];
        sentAt: string | null;
        editedSinceBuild: boolean;
        unfilled: string[];
      })
    | null;
  versions: { version: number; documentId: string; total: number; sentAt: string | null; createdBy: Ref | null; createdAt: string }[];
};

export type ProposalList = {
  proposals: ProposalSummary[];
  stats: { awaiting: number; awaitingValue: number; acceptedThisMonth: number; acceptRate: number | null; expiringSoon: number };
};

export type ProposalInput = Partial<{
  title: string;
  clientId: string | null;
  dealId: string | null;
  recipientName: string | null;
  recipientEmail: string | null;
  templateId: string | null;
  validUntil: string | null;
  items: ProposalItem[];
}>;

export type ProposalSettings = {
  prefix: string;
  nextNumber: number;
  validityDays: number;
  reminderDays: number;
  templateId: string | null;
  emailMessage: string | null;
};

export type ProposalOptions = {
  clients: { id: string; name: string; contacts: { name: string; email: string | null; isPrimary: boolean }[] }[];
  deals: { id: string; title: string; clientId: string | null; company: string | null; contact: string | null; contactEmail: string | null; value: number }[];
  templates: { id: string; name: string; category: string }[];
  settings: ProposalSettings;
};

export type ProposalSection = { id: string; title: string; content: string; createdBy: Ref | null; updatedAt: string };

export type PublicProposal = {
  organization: { name: string; address: string | null; phone: string | null; website: string | null };
  number: string;
  title: string;
  version: number;
  status: ProposalStatus;
  recipientName: string | null;
  company: string | null;
  validUntil: string | null;
  sentAt: string;
  total: number;
  acceptedName: string | null;
  respondedAt: string | null;
  document: { header: string; content: string; footer: string; page: PageSettings };
};
