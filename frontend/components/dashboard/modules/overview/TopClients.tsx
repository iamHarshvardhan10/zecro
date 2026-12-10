"use client";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { formatCurrency } from "@/lib/format";
import { useAppSelector } from "@/redux/hooks";
import { selectClients } from "@/redux/slices/crmSlice";

export function TopClients() {
  const clients = [...useAppSelector(selectClients)]
    .sort((a, b) => b.lifetimeValue - a.lifetimeValue)
    .slice(0, 5);
  const max = clients[0]?.lifetimeValue ?? 1;

  return (
    <SectionCard title="Top clients" description="By lifetime value">
      <ul className="space-y-4">
        {clients.map((client) => (
          <li key={client.id} className="flex items-center gap-3">
            <UserAvatar name={client.company} size="sm" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex justify-between gap-2 text-sm">
                <span className="truncate text-ink">{client.company}</span>
                <span className="text-ink-muted">{formatCurrency(client.lifetimeValue)}</span>
              </div>
              <MeterBar
                value={(client.lifetimeValue / max) * 100}
                label={`${client.company} lifetime value`}
              />
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
