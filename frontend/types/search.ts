export type SearchGroupKey =
  | "clients"
  | "deals"
  | "proposals"
  | "invoices"
  | "projects"
  | "tasks"
  | "people"
  | "documents"
  | "inventory"
  | "meetings";

export type SearchItem = { id: string; title: string; subtitle: string | null; href: string };
export type SearchGroup = { key: SearchGroupKey; label: string; items: SearchItem[] };
