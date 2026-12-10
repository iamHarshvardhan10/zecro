"use client";

import { useState } from "react";

import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { KanbanBoard } from "@/components/dashboard/common/KanbanBoard";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { PRIORITY, TASK_STATUS } from "@/constants/dashboard/status";
import { formatDate } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { moveTask, selectTasks } from "@/redux/slices/tasksSlice";
import type { Task } from "@/types/dashboard";

import { AddTaskDialog } from "./AddTaskDialog";
import { TaskCard } from "./TaskCard";
import { ASSIGNEES, TASK_COLUMNS } from "./taskOptions";

type View = "board" | "list";
const ALL = "all";

const LIST_COLUMNS: Column<Task>[] = [
  { id: "title", header: "Task", sortKey: "title", cell: (t) => <span className="font-medium">{t.title}</span> },
  { id: "project", header: "Project", sortKey: "project", cell: (t) => t.project, className: "hidden md:table-cell" },
  { id: "status", header: "Status", sortKey: "status", cell: (t) => <StatusPill {...TASK_STATUS[t.status]} /> },
  { id: "priority", header: "Priority", sortKey: "priority", cell: (t) => <StatusPill {...PRIORITY[t.priority]} /> },
  {
    id: "assignee",
    header: "Assignee",
    sortKey: "assignee",
    className: "hidden lg:table-cell",
    cell: (t) => (
      <span className="flex items-center gap-2">
        <UserAvatar name={t.assignee} size="sm" /> {t.assignee}
      </span>
    ),
  },
  { id: "due", header: "Due", sortKey: "dueDate", align: "right", cell: (t) => formatDate(t.dueDate) },
];

export function TasksView() {
  const dispatch = useAppDispatch();
  const tasks = useAppSelector(selectTasks);
  const [view, setView] = useState<View>("board");
  const [assignee, setAssignee] = useState<string>(ALL);

  const visible = assignee === ALL ? tasks : tasks.filter((task) => task.assignee === assignee);
  const done = tasks.filter((task) => task.status === "done").length;

  return (
    <>
      <PageHeader
        title="Tasks"
        description={`${tasks.length - done} open · ${done} completed. Drag cards between columns to update status.`}
        actions={<AddTaskDialog />}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs<View>
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: "Board" },
            { value: "list", label: "List" },
          ]}
        />
        <SelectField
          aria-label="Filter by assignee"
          value={assignee}
          onChange={setAssignee}
          className="sm:w-52"
          options={[{ value: ALL, label: "All assignees" }, ...ASSIGNEES.map((a) => ({ value: a, label: a }))]}
        />
      </div>

      {view === "board" ? (
        <KanbanBoard
          columns={TASK_COLUMNS}
          items={visible}
          getItemId={(task) => task.id}
          getColumnId={(task) => task.status}
          onMove={(id, status) => dispatch(moveTask({ id, status }))}
          renderCard={(task) => <TaskCard task={task} />}
        />
      ) : (
        <DataTable
          data={visible}
          columns={LIST_COLUMNS}
          getRowId={(task) => task.id}
          searchKeys={["title", "project", "assignee"]}
          searchPlaceholder="Search tasks…"
          initialSort={{ key: "dueDate", direction: "asc" }}
        />
      )}
    </>
  );
}
