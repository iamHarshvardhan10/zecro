"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";

/** Monthly spending limits per category (expenses + vendor bills). */
export function BudgetsTab({ canManage }: { canManage: boolean }) {
  const { data, error, setData } = useApiData(api.budgets);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>;
  if (!data) return <Loader2 className="mx-auto mt-12 size-6 animate-spin text-ink-muted" />;
  const value = (k: string, current: number | null) => draft[k] ?? (current ? String(current) : "");
  const dirty = Object.keys(draft).length > 0;
  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      setData(await api.setBudgets(Object.entries(draft).map(([category, v]) => ({ category, monthlyLimit: Number(v) || null }))));
      setDraft({});
      setNotice("Budgets saved.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="max-w-2xl space-y-4">
      <p className="text-sm text-ink-muted">Set a monthly limit for the categories you want to watch. The overview shows this month&apos;s spending against them. Project budgets are set on each project&apos;s finance page.</p>
      <div className="divide-y divide-border rounded-2xl border border-border bg-white">
        {data.map((b) => (
          <label key={b.key} className="flex items-center justify-between gap-4 px-4 py-2.5">
            <span className="text-sm text-ink">{b.label}</span>
            <span className="flex items-center gap-1 text-sm text-ink-muted">
              ₹
              <Input
                type="number"
                min={0}
                step={500}
                disabled={!canManage}
                value={value(b.key, b.monthlyLimit)}
                onChange={(e) => setDraft((d) => ({ ...d, [b.key]: e.target.value }))}
                placeholder="No limit"
                className="h-8 w-36 text-right"
              />
              / month
            </span>
          </label>
        ))}
      </div>
      {canManage && (
        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={!dirty || saving}>
            {saving && <Loader2 className="animate-spin" />} Save budgets
          </Button>
          {notice && <span className="text-sm text-ink-muted">{notice}</span>}
        </div>
      )}
    </div>
  );
}
