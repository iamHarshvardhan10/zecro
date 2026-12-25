"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

const SAME_LINK = "zecroo:same-link";

/**
 * State that starts from a link's `?name=` and follows later links to the same page, so a search
 * result or notification opens its record even when that page is already on screen.
 * `version` goes up each time a link is followed.
 */
export function useLinkParam(name: string) {
  const params = useSearchParams();
  const url = params.toString();
  const linked = params.get(name);
  const [state, setState] = useState({ url, value: linked, version: 0 });
  if (state.url !== url) setState({ url, value: linked, version: state.version + 1 });

  useEffect(() => {
    // The same link again (its record was closed in between): the URL doesn't change.
    const reopen = () => setState((s) => ({ ...s, value: linked, version: s.version + 1 }));
    window.addEventListener(SAME_LINK, reopen);
    return () => window.removeEventListener(SAME_LINK, reopen);
  }, [linked]);

  const setValue = useCallback((value: string | null) => setState((s) => ({ ...s, value })), []);
  return [state.value, setValue, state.version] as const;
}

/** Follows a dashboard link; if the page already shows that very link, asks it to open the record again. */
export function useOpenLink() {
  const router = useRouter();
  return useCallback(
    (href: string) => {
      if (window.location.pathname + window.location.search === href) window.dispatchEvent(new Event(SAME_LINK));
      else router.push(href);
    },
    [router],
  );
}
