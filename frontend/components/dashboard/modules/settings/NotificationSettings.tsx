"use client";

import {
  AtSign,
  BriefcaseBusiness,
  CalendarClock,
  CircleCheckBig,
  Hash,
  ListTodo,
  Sunrise,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import type { NotificationKind } from "@/types/notifications";

import { IosInstallSteps } from "../notifications/IosInstallSteps";
import { useNotifications, type DeviceStatus } from "../notifications/NotificationsProvider";

const KINDS: { kind: NotificationKind; label: string; description: string; icon: LucideIcon }[] = [
  { kind: "direct", label: "Messages to you", description: "Direct messages, mentions and replies in your threads", icon: AtSign },
  { kind: "channel", label: "All channel messages", description: "Every other message in your channels (muted channels never notify)", icon: Hash },
  { kind: "meeting", label: "Meetings", description: "Invitations, changes, starting in 10 minutes, started, a guest waiting", icon: Video },
  { kind: "schedule", label: "Your schedule", description: "Your events, work blocks and deadlines, at the reminders you set and when they start", icon: CalendarClock },
  { kind: "task", label: "Tasks and follow-ups", description: "Work given to you, and follow-ups when they’re due", icon: ListTodo },
  { kind: "summary", label: "Morning summary", description: "What’s still pending, at 9:30 on your working days", icon: Sunrise },
  { kind: "approval", label: "Leave and expenses", description: "Requests waiting for you, and decisions on yours", icon: CircleCheckBig },
  { kind: "business", label: "Proposals and stock", description: "A client opens or answers your proposal; items run low", icon: BriefcaseBusiness },
];

const DEVICE_TEXT: Record<DeviceStatus, string> = {
  loading: "Checking this browser…",
  on: "On. Notifications reach you here even when Zecroo is closed.",
  off: "Off in this browser.",
  blocked: "Blocked. Allow notifications for this site in your browser’s settings (the icon next to the address), then reload.",
  "not-configured": "Not available yet: an administrator has to finish setting up notifications on the server.",
  "ios-install": "On iPhone and iPad, notifications work once Zecroo is on your Home Screen:",
  "ios-update": "Update this device to iOS 16.4 or later to get notifications. Until then they’re in the bell menu.",
  unsupported: "This browser can’t show notifications. They’re still in the bell menu.",
};

export function NotificationSettings() {
  const { device, enable, disable, settings, setKindMuted } = useNotifications();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "That didn’t work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendTest = () =>
    run(async () => ((await api.testNotification()).sent ? "Sent. It should pop up in a moment." : "It couldn’t be delivered. Turn notifications off and on again."));

  return (
    <div className="space-y-6">
      <SectionCard
        title="This device"
        description={DEVICE_TEXT[device]}
        action={
          (device === "on" || device === "off") && (
            <Switch
              aria-label="Notifications on this device"
              checked={device === "on"}
              disabled={busy}
              onCheckedChange={(on) => run(async () => (await (on ? enable() : disable()), null))}
            />
          )
        }
      >
        {device === "ios-install" && (
          <div className="text-sm text-ink-muted">
            <IosInstallSteps />
          </div>
        )}
        {device === "on" && (
          <Button variant="outline" size="sm" disabled={busy} onClick={sendTest}>
            Send a test
          </Button>
        )}
        {message && (
          <p role="status" className="mt-2 text-xs text-ink-muted">
            {message}
          </p>
        )}
      </SectionCard>

      <SectionCard title="What pops up" description="For all your devices. Anything you switch off here still shows in the bell menu, or in Connect for messages.">
        <ul className="divide-y divide-border">
          {KINDS.map(({ kind, label, description, icon: Icon }) => (
            <li key={kind} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-ink">
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <Label htmlFor={`notify-${kind}`} className="text-sm text-ink">
                  {label}
                </Label>
                <p className="text-xs text-ink-muted">{description}</p>
              </div>
              <Switch
                id={`notify-${kind}`}
                checked={!settings?.mutedKinds.includes(kind)}
                disabled={!settings || busy}
                onCheckedChange={(on) => run(async () => (await setKindMuted(kind, !on), null))}
              />
            </li>
          ))}
        </ul>
      </SectionCard>
    </div>
  );
}
