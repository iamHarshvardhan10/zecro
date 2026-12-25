import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminOrganization } from "@/types/admin";

const DAY_MS = 86_400_000;

export const plural = (n: number, one: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : `${one}s`}`;

export const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
export const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** "Today", "3 days ago", "Never" */
export const fmtAgo = (iso: string | null) => {
  if (!iso) return "Never";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS);
  return days <= 0 ? "Today" : days < 60 ? `${plural(days, "day")} ago` : fmtDate(iso);
};

export const fmtBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
};

const daysUntil = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / DAY_MS);

export function SubscriptionPill({ org }: { org: Pick<AdminOrganization, "status" | "periodEnd"> }) {
  if (org.status === "trialing") {
    const left = org.periodEnd ? daysUntil(org.periodEnd) : null;
    if (left === null) return <StatusPill label="Trial" tone="info" />;
    return left <= 0 ? <StatusPill label="Trial ended" tone="warning" /> : <StatusPill label={`Trial: ${plural(left, "day")} left`} tone="info" />;
  }
  if (org.status === "past_due") return <StatusPill label="Payment due" tone="warning" />;
  if (org.status === "canceled") return <StatusPill label="Canceled" tone="neutral" />;
  return <StatusPill label="Active" tone="success" />;
}

/** What a page shows until its data is there. */
export function LoadState({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
      {error}
    </p>
  ) : (
    <Skeleton className="h-96 w-full rounded-2xl" />
  );
}
