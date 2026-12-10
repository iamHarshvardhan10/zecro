import { MockWindow } from "./MockWindow";
import { SearchField } from "./SearchField";
import { StatusBadge } from "./StatusBadge";

type Column = {
  title: string;
  count: number;
  cards: { tag: string; tone: "info" | "warning" | "success"; text: string }[];
};

const COLUMNS: Column[] = [
  {
    title: "Backlog",
    count: 3,
    cards: [
      { tag: "CRM", tone: "info", text: "Improve lead tracking with automated follow-ups" },
      { tag: "Design", tone: "warning", text: "Create proposal templates for sending clients" },
    ],
  },
  {
    title: "To Do",
    count: 2,
    cards: [
      { tag: "Ops", tone: "success", text: "Add invoice reminders to the finance flow" },
      { tag: "CRM", tone: "info", text: "Consolidate customer messages in one inbox" },
    ],
  },
];

export function TaskBoardMock() {
  return (
    <MockWindow title="Task board" actions={<SearchField placeholder="Search tasks" />}>
      <div className="mb-3 flex gap-1.5">
        {["Board view", "List view"].map((view, index) => (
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

      <div className="grid grid-cols-2 gap-3">
        {COLUMNS.map((column) => (
          <div key={column.title} className="space-y-2 rounded-xl bg-surface p-2">
            <p className="flex items-center gap-1.5 font-medium">
              {column.title}
              <span className="grid size-4 place-items-center rounded-full bg-brand-purple-soft text-[9px]">
                {column.count}
              </span>
            </p>
            {column.cards.map((card) => (
              <div key={card.text} className="space-y-1.5 rounded-lg bg-white p-2 shadow-xs">
                <StatusBadge tone={card.tone}>{card.tag}</StatusBadge>
                <p className="leading-snug text-ink-muted">{card.text}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
    </MockWindow>
  );
}
