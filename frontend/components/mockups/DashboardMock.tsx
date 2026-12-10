import { TrendingUp } from "lucide-react";

import { MockWindow } from "./MockWindow";

const STATS = [
  { label: "Sales", hint: "Since yesterday", value: "1,240" },
  { label: "Leads", hint: "Since yesterday", value: "312" },
];

// Two smooth series drawn as SVG paths (viewBox 0 0 300 100).
const PRIMARY_LINE =
  "M0 80 C30 70 45 40 75 48 S120 85 150 60 S205 20 235 35 S280 30 300 12";
const SECONDARY_LINE =
  "M0 90 C35 85 50 70 80 72 S130 90 160 78 S210 55 240 62 S285 50 300 44";

export function DashboardMock() {
  return (
    <MockWindow title="Dashboard">
      <div className="grid grid-cols-2 gap-3">
        {STATS.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border p-2.5">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-medium">{stat.label}</p>
                <p className="text-[9px] text-ink-subtle">{stat.hint}</p>
              </div>
              <p className="font-medium">{stat.value}</p>
            </div>
            <div className="mt-2 h-1 rounded-full bg-surface">
              <div className="h-full w-2/3 rounded-full bg-brand-lime" />
            </div>
          </div>
        ))}
      </div>

      <div className="relative mt-3 rounded-xl border border-border p-2.5">
        <div className="flex items-center justify-between">
          <p className="font-medium">Orders</p>
          <p className="flex items-center gap-1 text-[9px] text-emerald-600">
            <TrendingUp className="size-3" /> +12.4%
          </p>
        </div>
        <svg viewBox="0 0 300 100" className="mt-2 h-28 w-full" preserveAspectRatio="none">
          <path d={SECONDARY_LINE} fill="none" stroke="#c48cf5" strokeWidth="2" />
          <path d={PRIMARY_LINE} fill="none" stroke="#8ab8f7" strokeWidth="2" />
        </svg>
        <div className="absolute top-10 right-4 rounded-lg bg-white px-2 py-1 shadow-md">
          <p className="text-[9px] text-ink-subtle">June 21</p>
          <p className="font-semibold">$48,300</p>
        </div>
      </div>
    </MockWindow>
  );
}
