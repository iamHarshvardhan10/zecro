import type { Priority, TaskStatus } from "@/types/dashboard";

export type PersonRef = { id: string; name: string };

export type DailyTask = {
  id: string;
  title: string;
  description: string | null;
  /** The day the task is on now, "YYYY-MM-DD". Unfinished tasks move forward to the current day by themselves. */
  date: string;
  /** The day it was first planned for. */
  plannedDate: string;
  /** Days it has been pending as of the viewed day (0 = planned for that day). */
  pendingDays: number;
  /** Set on an earlier day's view when the task wasn't finished that day and moved on (read-only history). */
  carriedForwardTo: string | null;
  status: TaskStatus;
  priority: Priority;
  tags: string[];
  assignee: PersonRef | null;
  createdBy: PersonRef | null;
  createdAt: string;
  updatedAt: string;
  /** The current user may edit, move and delete this task (its assignee, or tasks.manage). */
  canEdit: boolean;
};

export type TeamMemberTasks = {
  member: PersonRef & { designation: string | null };
  tasks: DailyTask[];
};

export type TaskDay = {
  date: string;
  /** The signed-in member's tasks for the day. */
  mine: DailyTask[];
  /** Every other active member, A to Z, with their tasks for the day. */
  team: TeamMemberTasks[];
  /** Tasks for the day whose assignee is gone. */
  unassigned: DailyTask[];
  /** tasks.manage: may assign tasks to anyone and edit any task. */
  canManage: boolean;
};

export type TaskInput = {
  title: string;
  description: string | null;
  date: string;
  assigneeId: string;
  status: TaskStatus;
  priority: Priority;
  tags: string[];
};
