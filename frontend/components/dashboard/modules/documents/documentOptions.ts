import type { StatusTone } from "@/types";
import type { DocumentCategory, DocumentStatus } from "@/types/documents";

export const CATEGORY_META: Record<DocumentCategory, { label: string; tone: StatusTone }> = {
  proposal: { label: "Proposal", tone: "info" },
  quotation: { label: "Quotation", tone: "blue" },
  invoice: { label: "Invoice", tone: "blue" },
  salary_slip: { label: "Salary slip", tone: "success" },
  offer_letter: { label: "Offer letter", tone: "warning" },
  contract: { label: "Contract", tone: "info" },
  letter: { label: "Letter", tone: "neutral" },
  other: { label: "Other", tone: "neutral" },
};

export const CATEGORY_OPTIONS = (Object.keys(CATEGORY_META) as DocumentCategory[]).map((value) => ({
  value,
  label: CATEGORY_META[value].label,
}));

export const DOCUMENT_STATUS_META: Record<DocumentStatus, { label: string; tone: StatusTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent", tone: "success" },
};

/** Default email message for a document. */
export function defaultEmail(category: DocumentCategory, title: string, senderName: string, orgName: string) {
  const what: Partial<Record<DocumentCategory, string>> = {
    proposal: "our proposal",
    quotation: "our quotation",
    invoice: "the invoice",
    salary_slip: "your salary slip",
    offer_letter: "your offer letter",
    contract: "the contract",
  };
  return {
    subject: `${title} · ${orgName}`,
    message: `Hello,\n\nPlease find attached ${what[category] ?? `"${title}"`} as a PDF and a Word file.\n\nDo let me know if you have any questions.\n\nRegards,\n${senderName}\n${orgName}`,
  };
}

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");
