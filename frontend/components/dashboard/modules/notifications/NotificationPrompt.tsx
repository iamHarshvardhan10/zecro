"use client";

import { BellRing, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { IosInstallSteps } from "./IosInstallSteps";
import { useNotifications } from "./NotificationsProvider";

const DISMISSED_KEY = "zecroo.notifications.prompt-dismissed";

/** Offers notifications once per browser, until they're on or the member says not now. */
export function NotificationPrompt() {
  const { device, enable } = useNotifications();
  // Rendered only in the browser (inside SessionGate), so localStorage can be read right away.
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY) === "1");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  if (dismissed || (device !== "off" && device !== "ios-install")) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
  };

  // The first time, the browser takes a few seconds to register with its push service.
  const turnOn = () => {
    setBusy(true);
    setError(false);
    enable()
      .catch(() => setError(true))
      .finally(() => setBusy(false));
  };

  return (
    <section aria-label="Turn on notifications" className="mx-4 mt-4 flex items-start gap-3 rounded-2xl bg-brand-purple-soft p-4 sm:mx-6">
      <BellRing className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden />
      <div className="min-w-0 flex-1 text-sm text-ink">
        <p>Get told about messages, meetings and tasks, even when Zecroo is closed.</p>
        {device === "ios-install" && (
          <div className="mt-2 text-ink-muted">
            <IosInstallSteps />
          </div>
        )}
        {error && (
          <p role="alert" className="mt-1 text-xs text-destructive">
            That didn’t work. Try again, or check this browser’s notification settings.
          </p>
        )}
      </div>
      {device === "off" && (
        <Button size="sm" disabled={busy} onClick={turnOn}>
          {busy ? "Turning on…" : "Turn on"}
        </Button>
      )}
      <Button variant="ghost" size="icon-sm" aria-label="Not now" onClick={dismiss}>
        <X />
      </Button>
    </section>
  );
}
