"use client";

import { AtSign, Bell, FileText, Hash, Loader2, MessageSquareText, Paperclip, Search, Smile, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { ConnectAppEvent, ConnectSettings } from "@/types/connect";

const FEATURES = [
  { icon: Hash, text: "Public & private channels" },
  { icon: Users, text: "Direct & group messages" },
  { icon: MessageSquareText, text: "Threads" },
  { icon: AtSign, text: "@mentions & @channel" },
  { icon: Smile, text: "Emoji reactions" },
  { icon: Paperclip, text: "Files & images" },
  { icon: Search, text: "Search, pins & saved" },
  { icon: Bell, text: "Live, with desktop alerts" },
];

const EVENT_LABELS: Record<ConnectAppEvent, { label: string; hint: string }> = {
  deal_won: { label: "Deal won", hint: "A deal moves to Won in the CRM" },
  proposal_accepted: { label: "Proposal accepted", hint: "A client accepts a proposal" },
  proposal_declined: { label: "Proposal declined", hint: "A client declines a proposal" },
  invoice_payment: { label: "Payment received", hint: "A payment is recorded on an invoice" },
  leave_requested: { label: "Leave requested", hint: "Someone asks for leave" },
  member_joined: { label: "New teammate", hint: "Someone accepts their invitation" },
};

/** Settings → Integrations: Zecroo Connect, the organization's own team chat. */
export function ConnectIntegration() {
  const canManage = usePermission("connect.manage");
  const [settings, setSettings] = useState<ConnectSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!canManage) return;
    api.connectSettings().then(setSettings, (err) => setError(err instanceof Error ? err.message : "Couldn't load the settings"));
  }, [canManage]);

  const update = async (change: Partial<Pick<ConnectSettings, "enabled" | "membersCanCreate" | "updatesChannelId" | "updateEvents">>) => {
    if (!settings) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    const previous = settings;
    setSettings({ ...settings, ...change });
    try {
      setSettings(await api.updateConnectSettings(change));
      setSaved(true);
    } catch (err) {
      setSettings(previous);
      setError(err instanceof Error ? err.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  const enabled = settings?.enabled ?? true;

  return (
    <SectionCard
      title="Zecroo Connect"
      description="Your team's own chat, built into Zecroo. No outside app or extra account needed."
      action={
        enabled ? (
          <Link href="/dashboard/connect" className={buttonVariants({ size: "sm", className: "rounded-full" })}>
            Open Connect
          </Link>
        ) : null
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl bg-gradient-to-br from-brand-lime-soft via-white to-brand-purple-soft p-4 sm:flex-row sm:items-center">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-lime text-2xl font-bold text-ink shadow-sm">Z</span>
          <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <span key={text} className="flex items-center gap-1.5 text-xs text-ink">
                <Icon className="size-3.5 shrink-0 text-ink-muted" aria-hidden /> {text}
              </span>
            ))}
          </div>
        </div>

        {!canManage ? (
          <p className="text-sm text-ink-muted">Every member can use Connect. Ask an admin to change its settings.</p>
        ) : !settings ? (
          error ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
          ) : (
            <Loader2 className="size-5 animate-spin text-ink-muted" />
          )
        ) : (
          <>
            <div className="divide-y divide-border">
              <Row
                id="connect-enabled"
                label="Turn on Zecroo Connect"
                hint={
                  settings.enabled
                    ? `${settings.stats.channels} channels · ${settings.stats.messages.toLocaleString("en-IN")} messages so far`
                    : "Members can't open Connect. Nothing is deleted while it's off."
                }
                checked={settings.enabled}
                disabled={saving}
                onChange={(enabled) => update({ enabled })}
              />
              <Row
                id="connect-create"
                label="Members can create channels"
                hint="Off: only admins (with the Connect permission) can create channels."
                checked={settings.membersCanCreate}
                disabled={saving || !settings.enabled}
                onChange={(membersCanCreate) => update({ membersCanCreate })}
              />
            </div>

            <div className="space-y-3 rounded-xl border border-border p-4">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <FileText className="size-4" aria-hidden /> App updates
                </p>
                <p className="text-xs text-ink-muted">Zecroo posts what happens in your other modules to a channel, so the team sees it as it happens.</p>
              </div>
              <label className="block space-y-1 text-xs text-ink-muted">
                Post updates to
                <select
                  value={settings.updatesChannelId ?? ""}
                  disabled={saving || !settings.enabled}
                  onChange={(e) => update({ updatesChannelId: e.target.value || null })}
                  className="block h-9 w-full max-w-xs rounded-md border border-border bg-white px-2 text-sm text-ink"
                >
                  <option value="">Don&apos;t post updates</option>
                  {settings.channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.name}
                    </option>
                  ))}
                </select>
              </label>
              {settings.channels.length === 0 && (
                <p className="text-xs text-ink-subtle">Open Connect once: it creates #general and #random for you.</p>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                {settings.events.map((event) => (
                  <label key={event} className="flex cursor-pointer items-start gap-2 rounded-lg p-2 hover:bg-surface">
                    <Checkbox
                      className="mt-0.5"
                      checked={settings.updateEvents.includes(event)}
                      disabled={saving || !settings.updatesChannelId || !settings.enabled}
                      onCheckedChange={(on) =>
                        update({ updateEvents: on ? [...settings.updateEvents, event] : settings.updateEvents.filter((e) => e !== event) })
                      }
                    />
                    <span>
                      <span className="block text-sm text-ink">{EVENT_LABELS[event].label}</span>
                      <span className="block text-xs text-ink-muted">{EVENT_LABELS[event].hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <p className="min-h-4 text-xs">
              {error ? <span className="text-red-600">{error}</span> : saving ? <span className="text-ink-muted">Saving…</span> : saved ? <span className="text-[#55700a]">Saved</span> : null}
            </p>
          </>
        )}
      </div>
    </SectionCard>
  );
}

function Row({ id, label, hint, checked, disabled, onChange }: { id: string; label: string; hint: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="text-sm text-ink">
          {label}
        </Label>
        <p className="text-xs text-ink-muted">{hint}</p>
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}
