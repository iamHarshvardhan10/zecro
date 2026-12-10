import type { ComponentType } from "react";

import type { MockupId } from "@/types";

import { DashboardMock } from "./DashboardMock";
import { ProjectsTableMock } from "./ProjectsTableMock";
import { TaskBoardMock } from "./TaskBoardMock";

export { DashboardMock } from "./DashboardMock";
export { InvoiceMock } from "./InvoiceMock";
export { ProjectDetailsMock } from "./ProjectDetailsMock";
export { ProjectsTableMock } from "./ProjectsTableMock";
export { TaskBoardMock } from "./TaskBoardMock";

/** Lets data files reference a mockup by id instead of importing components. */
export const MOCKUP_REGISTRY: Record<MockupId, ComponentType> = {
  taskBoard: TaskBoardMock,
  projects: ProjectsTableMock,
  dashboard: DashboardMock,
};
