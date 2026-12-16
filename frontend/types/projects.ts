import type { Accent } from "@/types";
import type { ProjectStatus } from "@/types/dashboard";

export type { ProjectStatus };

type PersonRef = { id: string; name: string };

/** A project as the Projects page sees it. Budget figures are never sent. */
export type ProjectItem = {
  id: string;
  name: string;
  description: string | null;
  /** Design, Development, Digital… (free text). */
  department: string | null;
  client: string | null;
  lead: PersonRef | null;
  team: PersonRef[];
  status: ProjectStatus;
  /** 0–100 */
  progress: number;
  /** "YYYY-MM-DD" */
  startDate: string | null;
  dueDate: string | null;
  accent: Accent;
  isOverdue: boolean;
  /** Tasks linked to the project. */
  tasks: { total: number; done: number };
  updatedAt: string;
};

export type ProjectList = {
  projects: ProjectItem[];
  /** Departments in use and from member profiles, for suggestions. */
  departments: string[];
  canManage: boolean;
};

export type ProjectMember = { id: string; name: string; designation: string | null; department: string | null };

export type ProjectInput = {
  name: string;
  description: string | null;
  department: string | null;
  clientName: string | null;
  leadId: string | null;
  teamIds: string[];
  status: ProjectStatus;
  progress: number;
  startDate: string | null;
  dueDate: string | null;
  accent: Accent;
};
