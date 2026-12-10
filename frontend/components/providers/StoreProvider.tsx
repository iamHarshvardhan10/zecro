"use client";

import { useState, type ReactNode } from "react";
import { Provider } from "react-redux";

import { makeStore } from "@/redux/store";

export function StoreProvider({ children }: { children: ReactNode }) {
  // Lazy initialiser guarantees the store is created once per client mount.
  const [store] = useState(makeStore);

  return <Provider store={store}>{children}</Provider>;
}
