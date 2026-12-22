import type { StatusTone } from "@/types";
import type { EmploymentStatus, EmploymentType, ExitType, FileCategory, LetterKind, TaskOwner } from "@/types/hr";

export const EMPLOYMENT_TYPES: { value: EmploymentType; label: string }[] = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "intern", label: "Intern" },
  { value: "contract", label: "Contract" },
  { value: "consultant", label: "Consultant" },
];
export const TYPE_LABEL = Object.fromEntries(EMPLOYMENT_TYPES.map((t) => [t.value, t.label])) as Record<EmploymentType, string>;

export const STATUS_META: Record<EmploymentStatus, { label: string; tone: StatusTone }> = {
  probation: { label: "On probation", tone: "info" },
  confirmed: { label: "Confirmed", tone: "success" },
  notice_period: { label: "Serving notice", tone: "warning" },
  exited: { label: "Left", tone: "neutral" },
};
export const STATUSES = (Object.keys(STATUS_META) as EmploymentStatus[]).map((value) => ({ value, label: STATUS_META[value].label }));

export const EXIT_TYPES: { value: ExitType; label: string }[] = [
  { value: "resigned", label: "Resigned" },
  { value: "terminated", label: "Terminated" },
  { value: "contract_ended", label: "Contract ended" },
  { value: "retired", label: "Retired" },
  { value: "absconded", label: "Absconded" },
  { value: "other", label: "Other" },
];
export const EXIT_LABEL = Object.fromEntries(EXIT_TYPES.map((t) => [t.value, t.label])) as Record<ExitType, string>;

export const OWNERS: { value: TaskOwner; label: string }[] = [
  { value: "hr", label: "HR" },
  { value: "it", label: "IT / Admin" },
  { value: "manager", label: "Manager" },
  { value: "employee", label: "Employee" },
];
export const OWNER_LABEL = Object.fromEntries(OWNERS.map((o) => [o.value, o.label])) as Record<TaskOwner, string>;

export const LETTERS: { value: LetterKind; label: string; when: string }[] = [
  { value: "offer", label: "Offer letter", when: "Before joining" },
  { value: "appointment", label: "Appointment letter", when: "On joining" },
  { value: "confirmation", label: "Confirmation letter", when: "End of probation" },
  { value: "relieving", label: "Relieving letter", when: "Last working day" },
  { value: "experience", label: "Experience certificate", when: "After leaving" },
];
export const LETTER_LABEL: Record<LetterKind, string> = {
  ...(Object.fromEntries(LETTERS.map((l) => [l.value, l.label])) as Record<Exclude<LetterKind, "other">, string>),
  other: "Letter",
};

export const FILE_CATEGORIES: { value: FileCategory; label: string }[] = [
  { value: "id_proof", label: "ID proof (PAN, Aadhaar, passport)" },
  { value: "address_proof", label: "Address proof" },
  { value: "education", label: "Education certificate" },
  { value: "experience", label: "Previous employment" },
  { value: "signed_letter", label: "Signed letter / contract" },
  { value: "photo", label: "Photo" },
  { value: "other", label: "Other" },
];
export const FILE_CATEGORY_LABEL = Object.fromEntries(FILE_CATEGORIES.map((c) => [c.value, c.label.split(" (")[0]])) as Record<FileCategory, string>;

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayMonthFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
/** "12 Jan 2027" */
export const fmtDate = (iso: string | null | undefined) => (iso ? dateFmt.format(new Date(`${iso}T00:00:00Z`)) : "—");
/** "12 Jan" from "MM-DD" or an ISO date */
export const fmtDayMonth = (md: string) => dayMonthFmt.format(new Date(`2000-${md.length === 5 ? md : md.slice(5)}T00:00:00Z`));

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const addDaysIso = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** 27 → "2 yrs 3 mos" */
export const tenure = (months: number | null) => {
  if (months == null) return "—";
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? `${y} yr${y === 1 ? "" : "s"}` : "", m ? `${m} mo${m === 1 ? "" : "s"}` : ""].filter(Boolean).join(" ") || "Under a month";
};

export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
