"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { COUNTS_CHANGED, api } from "@/lib/api";

/** My open tasks and the overdue invoices, refreshed on every page change, on return to the tab and after edits. */
export function useSidebarCounts() {
  const pathname = usePathname();
  const [counts, setCounts] = useState({ tasks: 0, invoices: 0 });

  useEffect(() => {
    let latest = 0;
    const load = () => {
      const run = ++latest;
      // If it fails, the last known counts stay.
      api.sidebarCounts().then((c) => run === latest && setCounts(c), () => undefined);
    };
    load();
    window.addEventListener("focus", load);
    window.addEventListener(COUNTS_CHANGED, load);
    return () => {
      latest = -1;
      window.removeEventListener("focus", load);
      window.removeEventListener(COUNTS_CHANGED, load);
    };
  }, [pathname]);

  return counts;
}
