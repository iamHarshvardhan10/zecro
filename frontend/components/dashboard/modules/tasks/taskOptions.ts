import type { KanbanColumn } from "@/components/dashboard/common/KanbanBoard";
import { TASK_STATUS } from "@/constants/dashboard/status";
import type { TaskStatus } from "@/types/dashboard";

export const ASSIGNEES = ["Olivia Brown", "Mia Turner", "Noah Wilson", "Ava Patel", "Ethan Hughes"];

const STATUS_ORDER: TaskStatus[] = ["backlog", "todo", "in_progress", "review", "done"];

export const TASK_COLUMNS: KanbanColumn<TaskStatus>[] = STATUS_ORDER.map((status) => ({
  id: status,
  label: TASK_STATUS[status].label,
  tone: TASK_STATUS[status].tone,
}));
