"use client";

import { ErrorMessage } from "@/components/common/ErrorMessage";
import "./globals.css";

/** Only when the root layout itself crashes: replaces the whole document. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-svh flex-col bg-background text-ink">
        <title>Something went wrong</title>
        <ErrorMessage {...props} />
      </body>
    </html>
  );
}
