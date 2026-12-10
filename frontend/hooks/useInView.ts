"use client";

import { useEffect, useRef, useState } from "react";

type Options = IntersectionObserverInit & {
  /** Stop observing after the element has been seen once. */
  once?: boolean;
};

/** Tracks whether an element is inside the viewport. */
export function useInView<T extends Element = HTMLDivElement>({
  once = true,
  root = null,
  rootMargin = "0px 0px -10% 0px",
  threshold = 0.1,
}: Options = {}) {
  const ref = useRef<T>(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setIsInView(false);
        }
      },
      { root, rootMargin, threshold },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [once, root, rootMargin, threshold]);

  return { ref, isInView };
}
