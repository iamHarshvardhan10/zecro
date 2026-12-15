import type { KanbanColumn } from "@/components/dashboard/common/KanbanBoard";
import { PRIORITY, TASK_STATUS } from "@/constants/dashboard/status";
import type { Priority, TaskStatus } from "@/types/dashboard";

const STATUS_ORDER: TaskStatus[] = ["backlog", "todo", "in_progress", "review", "done"];

export const TASK_COLUMNS: KanbanColumn<TaskStatus>[] = STATUS_ORDER.map((status) => ({
  id: status,
  label: TASK_STATUS[status].label,
  tone: TASK_STATUS[status].tone,
}));

export const STATUS_OPTIONS = STATUS_ORDER.map((s) => ({ value: s, label: TASK_STATUS[s].label }));

export const PRIORITY_OPTIONS = (["low", "medium", "high", "urgent"] as Priority[]).map((p) => ({
  value: p,
  label: PRIORITY[p].label,
}));
