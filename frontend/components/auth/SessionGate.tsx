"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { unsubscribeDevice } from "@/lib/push";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { selectSession, sessionLoaded, signedOut } from "@/redux/slices/authSlice";

/**
 * Loads the session (GET /api/auth/me) before rendering the dashboard.
 * An invalid/expired session clears the cookie and goes to /login.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const session = useAppSelector(selectSession);
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (session) return;
    let cancelled = false;

    api
      .me()
      .then((s) => !cancelled && dispatch(sessionLoaded(s)))
      .catch(async (err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          // Clear the stale cookie so the proxy doesn't send us straight back here.
          await api.logout().catch(() => {});
          unsubscribeDevice().catch(() => {}); // no notifications here until someone signs in again
          dispatch(signedOut());
          // Read the URL here rather than with usePathname(): that hook would stop dynamic dashboard
          // routes (e.g. /dashboard/documents/[id]) from prerendering their shell.
          const here = window.location.pathname + window.location.search;
          router.replace(`/login?next=${encodeURIComponent(here)}`);
        } else {
          setError(err instanceof Error ? err.message : "Could not load your account");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [session, attempt, dispatch, router]);

  if (session) return children;

  return (
    <div className="grid min-h-svh place-items-center p-6">
      {error ? (
        <div role="alert" className="flex max-w-sm flex-col items-center gap-3 text-center">
          <p className="text-sm text-ink">{error}</p>
          <Button
            variant="outline"
            onClick={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        <Loader2 className="size-6 animate-spin text-ink-muted" aria-label="Loading your workspace" />
      )}
    </div>
  );
}
