import type { PersonRef } from "./discussions";

export type DocumentCategory =
  | "proposal"
  | "quotation"
  | "invoice"
  | "salary_slip"
  | "offer_letter"
  | "contract"
  | "letter"
  | "other";

export type DocumentStatus = "draft" | "sent";

export type PaperSize = "A4" | "Letter" | "Legal";

/** Page layout; margins in millimetres. */
export type PageSettings = {
  size: PaperSize;
  orientation: "portrait" | "landscape";
  margins: { top: number; right: number; bottom: number; left: number };
};

export type FieldType = "text" | "multiline" | "number" | "date";

/** A fill-in field of a template, e.g. { key: "client_name", label: "Client name" }. */
export type TemplateField = {
  key: string;
  label: string;
  type: FieldType;
  defaultValue: string;
};

/** HTML body, header and footer plus the page layout: what the editor works on. */
export type DocumentBody = {
  content: string;
  header: string;
  footer: string;
  page: PageSettings;
  fields: TemplateField[];
};

export type TemplateSummary = {
  id: string;
  name: string;
  description: string | null;
  category: DocumentCategory;
  fieldCount: number;
  documentCount: number;
  createdBy: PersonRef | null;
  createdAt: string;
  updatedAt: string;
};

export type TemplateDetail = TemplateSummary & DocumentBody;

export type TemplateInput = Partial<DocumentBody> & {
  name?: string;
  description?: string | null;
  category?: DocumentCategory;
};

export type DocumentEmailRecord = {
  id: string;
  to: string[];
  cc: string[];
  subject: string;
  formats: ("pdf" | "docx")[];
  /** Handed to the mail server. */
  delivered: boolean;
  sentBy: PersonRef | null;
  createdAt: string;
};

export type DocumentSummary = {
  id: string;
  title: string;
  category: DocumentCategory;
  status: DocumentStatus;
  template: { id: string; name: string } | null;
  createdBy: PersonRef | null;
  lastSentAt: string | null;
  emailCount: number;
  createdAt: string;
  updatedAt: string;
};

export type DocumentDetail = DocumentSummary & DocumentBody & { emails: DocumentEmailRecord[] };

export type DocumentInput = Partial<DocumentBody> & {
  title?: string;
  category?: DocumentCategory;
  templateId?: string | null;
};

export type DocumentSendInput = {
  to: string[];
  cc: string[];
  subject: string;
  message: string;
  formats: ("pdf" | "docx")[];
};

export type DocumentSendResult = {
  delivered: boolean;
  email: DocumentEmailRecord;
  message: string;
};
