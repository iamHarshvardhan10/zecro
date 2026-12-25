import type { Metadata } from "next";
import { Suspense } from "react";

import { TasksView } from "@/components/dashboard/modules/tasks/TasksView";

export const metadata: Metadata = { title: "Tasks" };

export default function TasksPage() {
  // TasksView reads ?date= from the URL.
  return (
    <Suspense>
      <TasksView />
    </Suspense>
  );
}
