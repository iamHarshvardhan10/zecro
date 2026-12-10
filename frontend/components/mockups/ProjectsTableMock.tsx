import type { StatusTone } from "@/types";

import { MockWindow } from "./MockWindow";
import { SearchField } from "./SearchField";
import { StatusBadge } from "./StatusBadge";

type Row = { name: string; status: string; tone: StatusTone; due: string };

const ROWS: Row[] = [
  { name: "BuildFlow", status: "Done", tone: "success", due: "Apr 02" },
  { name: "PrintPilot", status: "Paused", tone: "warning", due: "Apr 09" },
  { name: "CloudBridge", status: "In progress", tone: "info", due: "Apr 14" },
  { name: "TaskFlow", status: "Done", tone: "success", due: "Apr 18" },
  { name: "SnoozyPlanner", status: "Paused", tone: "warning", due: "Apr 22" },
  { name: "ProjectFlow", status: "Paused", tone: "warning", due: "May 01" },
  { name: "GreenEdge", status: "In progress", tone: "info", due: "May 06" },
];

export function ProjectsTableMock() {
  return (
    <MockWindow title="Projects" actions={<SearchField placeholder="Search projects" />}>
      <div className="mb-3 flex gap-1.5">
        {["All projects", "Archived"].map((view, index) => (
          <span
            key={view}
            className={
              index === 0
                ? "rounded-md bg-surface px-2 py-1 font-medium"
                : "rounded-md px-2 py-1 text-ink-muted"
            }
          >
            {view}
          </span>
        ))}
      </div>

      <table className="w-full text-left">
        <thead className="text-[9px] text-ink-subtle">
          <tr>
            <th className="pb-2 font-normal">Name</th>
            <th className="pb-2 font-normal">Status</th>
            <th className="pb-2 font-normal">Due</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.name} className="border-t border-border">
              <td className="py-1.5 font-medium">{row.name}</td>
              <td className="py-1.5">
                <StatusBadge tone={row.tone}>{row.status}</StatusBadge>
              </td>
              <td className="py-1.5 text-ink-muted">{row.due}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </MockWindow>
  );
}
