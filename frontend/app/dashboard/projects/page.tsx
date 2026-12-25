import type { Metadata } from "next";
import { Suspense } from "react";

import { ProjectsView } from "@/components/dashboard/modules/projects/ProjectsView";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  // ProjectsView reads ?project= from the URL.
  return (
    <Suspense>
      <ProjectsView />
    </Suspense>
  );
}
