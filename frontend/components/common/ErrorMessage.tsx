"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

/** Shown in place of a page that crashed. No product name: customers' own clients can see it too (/i, /p, /m). */
export function ErrorMessage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl text-ink">Something went wrong</h1>
      <p className="max-w-sm text-sm text-ink-muted">This page ran into a problem. Try again, and if it keeps happening, reload the page.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button className="rounded-full" onClick={() => retry()}>
          Try again
        </Button>
        <Button variant="outline" className="rounded-full" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
      </div>
    </div>
  );
}
