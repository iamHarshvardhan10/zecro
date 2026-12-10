"use client";

import type { LucideIcon } from "lucide-react";
import { useState } from "react";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export type ToggleItem = {
  id: string;
  label: string;
  description: string;
  icon?: LucideIcon;
  defaultOn?: boolean;
};

/** List of labelled on/off switches. Used for notifications and integrations. */
export function ToggleList({ items }: { items: ToggleItem[] }) {
  const [enabled, setEnabled] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(items.map((item) => [item.id, item.defaultOn ?? false])),
  );

  return (
    <ul className="divide-y divide-border">
      {items.map(({ id, label, description, icon: Icon }) => (
        <li key={id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
          {Icon && (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-ink">
              <Icon className="size-4" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <Label htmlFor={`toggle-${id}`} className="text-sm text-ink">
              {label}
            </Label>
            <p className="text-xs text-ink-muted">{description}</p>
          </div>
          <Switch
            id={`toggle-${id}`}
            checked={enabled[id]}
            onCheckedChange={(checked) => setEnabled((prev) => ({ ...prev, [id]: checked }))}
          />
        </li>
      ))}
    </ul>
  );
}
