"use client";

import { useAppSelector } from "@/redux/hooks";
import { selectPermissions, selectSession } from "@/redux/slices/authSlice";
import type { Session } from "@/types/auth";

/**
 * The logged-in session. Only use inside the dashboard, where <SessionGate>
 * guarantees it is loaded before anything renders.
 */
export function useSession(): Session {
  const session = useAppSelector(selectSession);
  if (!session) throw new Error("useSession must be used inside <SessionGate>");
  return session;
}

/** True if the current user has every one of the given permissions. */
export function usePermission(...keys: string[]): boolean {
  const permissions = useAppSelector(selectPermissions);
  return keys.every((key) => permissions.includes(key));
}
