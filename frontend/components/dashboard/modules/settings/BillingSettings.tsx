import { Check } from "lucide-react";

import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { Button } from "@/components/ui/button";

const USAGE = [
  { label: "Seats", used: 8, limit: 10 },
  { label: "Invoices this month", used: 10, limit: 50 },
  { label: "Storage (GB)", used: 3.2, limit: 10 },
];

const PLAN_FEATURES = ["Unlimited clients", "CRM, invoicing & scheduling", "Email support"];

export function BillingSettings() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SectionCard title="Current plan" description="Renews on Dec 27, 2026">
        <div className="space-y-4 rounded-xl bg-gradient-to-br from-brand-lime-soft to-brand-lime p-5">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-sm text-ink/70">Team plan</p>
              <p className="text-3xl font-medium text-ink">
                $49<span className="text-sm font-normal text-ink/70">/month</span>
              </p>
            </div>
            <Button className="rounded-full">Upgrade</Button>
          </div>
          <ul className="space-y-1.5 text-sm text-ink">
            {PLAN_FEATURES.map((feature) => (
              <li key={feature} className="flex items-center gap-2">
                <Check className="size-4" aria-hidden /> {feature}
              </li>
            ))}
          </ul>
        </div>
      </SectionCard>

      <SectionCard title="Usage" description="Resets at the start of each billing cycle">
        <ul className="space-y-5">
          {USAGE.map((item) => {
            const pct = (item.used / item.limit) * 100;
            return (
              <li key={item.label} className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-ink">{item.label}</span>
                  <span className="text-xs text-ink-muted">
                    {item.used} / {item.limit}
                  </span>
                </div>
                <MeterBar value={pct} accent={pct >= 80 ? "purple" : "blue"} label={item.label} />
              </li>
            );
          })}
        </ul>
      </SectionCard>
    </div>
  );
}
