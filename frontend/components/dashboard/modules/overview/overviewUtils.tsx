import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import type { LeaveType } from "@/types/leaves";

export { inr, inrShort } from "@/components/dashboard/modules/invoices/invoiceOptions";

export const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  vacation: "Casual",
  sick: "Sick",
  personal: "Personal",
  parental: "Parental",
};

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

/** "23 Dec" for an ISO date, without timezone drift. */
export const shortDate = (iso: string) => dayFmt.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

/** "23 Dec" or "23–26 Dec" for a date range. */
export const dateRange = (from: string, to: string) => (from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`);

/** "9:42 AM" in the browser's time zone. */
export const clockTime = (iso: string) => timeFmt.format(new Date(iso));

/** "Today", "Tomorrow", "in 5 days". */
export const inDaysLabel = (days: number) => (days <= 0 ? "Today" : days === 1 ? "Tomorrow" : `in ${days} days`);

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** "8h 12m" between two timestamps. */
export function workedLabel(from: string, to: string) {
  const minutes = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000));
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** The small "View all" link in a card's title row. */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={buttonVariants({ variant: "ghost", size: "sm" })}>
      {children}
    </Link>
  );
}

/** A compact figure inside a card: label over value. */
export function MiniStat({ label, value, tone }: { label: string; value: ReactNode; tone?: "danger" | "success" }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2.5">
      <p className="text-xs text-ink-muted">{label}</p>
      <p
        className={
          tone === "danger" ? "text-lg font-medium text-red-600" : tone === "success" ? "text-lg font-medium text-[#55700a]" : "text-lg font-medium text-ink"
        }
      >
        {value}
      </p>
    </div>
  );
}

/** One line in a list: a lead (avatar / icon), a title with a sub-line, and something on the right. */
export function ListRow({
  lead,
  title,
  sub,
  end,
  href,
}: {
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  end?: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      {lead}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-ink">{title}</p>
        {sub && <p className="truncate text-xs text-ink-subtle">{sub}</p>}
      </div>
      {end && <div className="shrink-0">{end}</div>}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface">
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3 py-2">{body}</div>
      )}
    </li>
  );
}

/** A quiet line shown when a list has nothing in it. */
export function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="py-4 text-center text-sm text-ink-muted">{children}</p>;
}
