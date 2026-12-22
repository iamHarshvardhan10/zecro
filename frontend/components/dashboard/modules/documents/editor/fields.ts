import type { Session } from "@/types/auth";
import type { FieldType, TemplateField } from "@/types/documents";

// Fill-in fields. In the HTML a field is <span data-field="key" data-label="Label">[Label]</span>
// (see FieldNode in extensions.ts). Custom fields are declared on the template; built-in ones are
// filled from the organization and the signed-in member when a document is created; page fields
// are filled when the PDF / Word file is made (header and footer only).

export type FieldRef = { key: string; label: string };

export const BUILT_IN_FIELDS: FieldRef[] = [
  { key: "org.name", label: "Organization name" },
  { key: "org.address", label: "Organization address" },
  { key: "org.phone", label: "Organization phone" },
  { key: "org.website", label: "Organization website" },
  { key: "sender.name", label: "Your name" },
  { key: "sender.email", label: "Your email" },
  { key: "today", label: "Today's date" },
];

export const PAGE_FIELDS: FieldRef[] = [
  { key: "page", label: "Page number" },
  { key: "numpages", label: "Total pages" },
];

const PAGE_KEYS = new Set(PAGE_FIELDS.map((f) => f.key));
export const isPageField = (key: string) => PAGE_KEYS.has(key);

export const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "multiline", label: "Several lines" },
  { value: "number", label: "Number / amount" },
  { value: "date", label: "Date" },
];

const longDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

/** Values for the built-in fields ("" when the organization hasn't filled that detail in). */
export function builtInValues(session: Session): Record<string, string> {
  const org = session.organization;
  const values: Record<string, string> = {
    "org.name": org.name,
    "org.address": org.address ?? "",
    "org.phone": org.phone ?? "",
    "org.website": org.website ?? "",
    "sender.name": session.user.name,
    "sender.email": session.user.email,
    today: longDate(new Date()),
  };
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));
}

/** How a typed value is written into the document ("2026-12-22" → "22 December 2026"). */
export function formatFieldValue(type: FieldType, value: string): string {
  if (type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return longDate(new Date(`${value}T00:00:00`));
  return value;
}

/** "Client name" → "client_name". */
export function keyFromLabel(label: string): string {
  const key = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(\d)/, "f_$1")
    .slice(0, 40);
  return key || "field";
}

/** The fields still in some HTML, in order of appearance, without duplicates (page fields excluded). */
export function fieldsInHtml(...htmls: string[]): FieldRef[] {
  const found = new Map<string, string>();
  const parser = new DOMParser();
  for (const html of htmls) {
    if (!html) continue;
    for (const el of parser.parseFromString(html, "text/html").querySelectorAll("span[data-field]")) {
      const key = el.getAttribute("data-field") ?? "";
      if (key && !isPageField(key) && !found.has(key)) found.set(key, el.getAttribute("data-label") || key);
    }
  }
  return [...found].map(([key, label]) => ({ key, label }));
}

/**
 * Replaces field markers with their values (as plain text; several lines become line breaks).
 * A field given "" is removed; fields not in `values` stay in place to be filled later.
 */
export function fillFieldsInHtml(html: string, values: Record<string, string>): string {
  if (!html || !html.includes("data-field")) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  for (const el of doc.querySelectorAll("span[data-field]")) {
    const value = values[el.getAttribute("data-field") ?? ""];
    if (value === undefined) continue;
    if (value === "") {
      el.remove();
      continue;
    }
    const parts = value.split(/\r?\n/);
    const nodes: Node[] = [];
    parts.forEach((line, i) => {
      if (i) nodes.push(doc.createElement("br"));
      nodes.push(doc.createTextNode(line));
    });
    el.replaceWith(...nodes);
  }
  return doc.body.innerHTML;
}

/**
 * Values to fill a template's custom fields with: the typed value, else its default, formatted.
 * Fields left empty are not included, so they stay in the document to be filled in later.
 */
export function customValues(fields: TemplateField[], typed: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    fields
      .map((f) => [f.key, formatFieldValue(f.type, (typed[f.key] ?? f.defaultValue ?? "").trim())] as const)
      .filter(([, v]) => v !== ""),
  );
}
