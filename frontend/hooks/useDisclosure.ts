"use client";

import { useCallback, useState } from "react";

/** Small helper for dialogs, sheets and popovers. */
export function useDisclosure(initial = false) {
  const [isOpen, setIsOpen] = useState(initial);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);

  return { isOpen, setIsOpen, open, close, toggle };
}
