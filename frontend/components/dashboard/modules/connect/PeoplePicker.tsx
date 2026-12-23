"use client";

import { Check, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import type { UserMap } from "./connectFormat";
import { PresenceAvatar } from "./connectUi";

/** Search and tick people from the organization. */
export function PeoplePicker({
  users,
  selected,
  onChange,
  exclude = [],
  meId,
  max,
}: {
  users: UserMap;
  selected: string[];
  onChange: (ids: string[]) => void;
  exclude?: string[];
  meId: string;
  max?: number;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return [...users.values()]
      .filter((u) => u.isActive && u.id !== meId && !exclude.includes(u.id))
      .filter((u) => !term || u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term) || u.department?.toLowerCase().includes(term))
      .slice(0, 50);
  }, [users, q, exclude, meId]);

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : max && selected.length >= max ? selected : [...selected, id]);

  return (
    <div className="space-y-2">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((id) => (
            <span key={id} className="flex items-center gap-1 rounded-full bg-brand-blue-soft py-0.5 pr-1 pl-2.5 text-xs text-[#2f68c0]">
              {users.get(id)?.name ?? "Member"}
              <button type="button" aria-label={`Remove ${users.get(id)?.name}`} onClick={() => toggle(id)} className="rounded-full p-0.5 hover:bg-white/60">
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email or department" className="pl-8" />
      </div>
      <ul className="max-h-64 overflow-y-auto rounded-lg border border-border">
        {list.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-ink-muted">No one matches.</li>
        ) : (
          list.map((u) => {
            const on = selected.includes(u.id);
            return (
              <li key={u.id}>
                <button type="button" onClick={() => toggle(u.id)} className={cn("flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface", on && "bg-surface")}>
                  <PresenceAvatar user={u} name={u.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{u.name}</span>
                    <span className="block truncate text-xs text-ink-subtle">{[u.designation, u.department].filter(Boolean).join(" · ") || u.email}</span>
                  </span>
                  <span className={cn("grid size-5 place-items-center rounded border", on ? "border-ink bg-ink text-white" : "border-border")}>
                    {on && <Check className="size-3.5" />}
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
