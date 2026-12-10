import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import type { Activity } from "@/types/dashboard";

export function RecentActivity({ items }: { items: Activity[] }) {
  return (
    <SectionCard title="Recent activity" description="Across all modules">
      <ol className="space-y-4">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3">
            <UserAvatar name={item.actor} size="sm" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="text-ink">
                <span className="font-medium">{item.actor}</span>{" "}
                <span className="text-ink-muted">{item.action}</span>
              </p>
              <p className="truncate text-xs text-ink-subtle">{item.target}</p>
            </div>
            <span className="shrink-0 text-xs text-ink-subtle">{item.time}</span>
          </li>
        ))}
      </ol>
    </SectionCard>
  );
}
