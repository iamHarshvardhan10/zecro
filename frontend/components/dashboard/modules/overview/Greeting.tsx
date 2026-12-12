"use client";

import { useSession } from "@/hooks/useSession";

function partOfDay(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** "Good morning, Olivia" for the logged-in user (rendered client-side, inside SessionGate). */
export function Greeting() {
  const { user } = useSession();
  return <>{`${partOfDay(new Date().getHours())}, ${user.name.split(" ")[0]}`}</>;
}
