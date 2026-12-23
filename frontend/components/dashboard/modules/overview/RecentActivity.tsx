import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import type { OverviewActivity } from "@/types/overview";

const MINUTE = 60_000;

/** "just now", "12m ago", "3h ago", "2d ago", then the date. */
function ago(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < MINUTE) return "just now";
  if (diff < 60 * MINUTE) return `${Math.floor(diff / MINUTE)}m ago`;
  if (diff < 24 * 60 * MINUTE) return `${Math.floor(diff / (60 * MINUTE))}h ago`;
  if (diff < 7 * 24 * 60 * MINUTE) return `${Math.floor(diff / (24 * 60 * MINUTE))}d ago`;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(iso));
}

export function RecentActivity({ items }: { items: OverviewActivity[] }) {
  return (
    <SectionCard title="Recent activity" description="Across the organization">
      {items.length === 0 ? (
        <p className="py-4 text-center text-sm text-ink-muted">Nothing has happened yet.</p>
      ) : (
        <ol className="space-y-4">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3">
              <UserAvatar name={item.actor?.name ?? "System"} size="sm" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-ink">
                  <span className="font-medium">{item.actor?.name ?? "Someone"}</span>{" "}
                  <span className="text-ink-muted">{item.action}</span>
                </p>
                <p className="truncate text-xs text-ink-subtle">{item.target}</p>
              </div>
              <span className="shrink-0 text-xs text-ink-subtle">{ago(item.createdAt)}</span>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
}
