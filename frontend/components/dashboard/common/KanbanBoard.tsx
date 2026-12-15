"use client";

import { useState, type DragEvent, type ReactNode } from "react";

import { TONE_CLASSES } from "@/constants/dashboard/status";
import { cn } from "@/lib/utils";
import type { StatusTone } from "@/types";

export type KanbanColumn<C extends string> = {
  id: C;
  label: string;
  tone: StatusTone;
};

type KanbanBoardProps<T, C extends string> = {
  columns: KanbanColumn<C>[];
  items: T[];
  getItemId: (item: T) => string;
  getColumnId: (item: T) => C;
  renderCard: (item: T) => ReactNode;
  onMove: (itemId: string, columnId: C) => void;
  /** Optional per-column summary, e.g. total deal value. */
  renderColumnMeta?: (items: T[]) => ReactNode;
  /**
   * "scroll": fixed-width columns in one row that scrolls sideways.
   * "wrap": columns share the available width; any that don't fit move to the next row,
   * so the board never scrolls sideways and cards stack downwards.
   */
  layout?: "scroll" | "wrap";
};

const DRAG_MIME = "text/kanban-item";

/**
 * Generic drag-and-drop board (native HTML5 DnD, no extra dependency).
 * Cards should also expose a "Move to" menu so the board works without a mouse.
 */
export function KanbanBoard<T, C extends string>({
  columns,
  items,
  getItemId,
  getColumnId,
  renderCard,
  onMove,
  renderColumnMeta,
  layout = "scroll",
}: KanbanBoardProps<T, C>) {
  const [overColumn, setOverColumn] = useState<C | null>(null);

  const handleDrop = (event: DragEvent, columnId: C) => {
    event.preventDefault();
    const itemId = event.dataTransfer.getData(DRAG_MIME);
    if (itemId) onMove(itemId, columnId);
    setOverColumn(null);
  };

  return (
    <div
      className={cn(
        layout === "wrap"
          ? "grid grid-cols-[repeat(auto-fit,minmax(min(100%,13.5rem),1fr))] items-start gap-3"
          : "flex gap-4 overflow-x-auto pb-2",
      )}
    >
      {columns.map((column) => {
        const columnItems = items.filter((item) => getColumnId(item) === column.id);

        return (
          <section
            key={column.id}
            aria-label={column.label}
            onDragOver={(event) => {
              event.preventDefault();
              setOverColumn(column.id);
            }}
            onDragLeave={() => setOverColumn((current) => (current === column.id ? null : current))}
            onDrop={(event) => handleDrop(event, column.id)}
            className={cn(
              "flex flex-col gap-3 rounded-2xl bg-surface p-3 transition-colors",
              layout === "wrap" ? "min-w-0" : "w-72 shrink-0",
              overColumn === column.id && "bg-brand-purple-soft/60 ring-2 ring-brand-purple/40",
            )}
          >
            <header className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-ink">{column.label}</span>
                <span
                  className={cn(
                    "grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[10px] font-medium",
                    TONE_CLASSES[column.tone],
                  )}
                >
                  {columnItems.length}
                </span>
              </div>
              {renderColumnMeta && (
                <span className="text-xs text-ink-muted">{renderColumnMeta(columnItems)}</span>
              )}
            </header>

            <ul className="flex min-h-24 flex-col gap-2">
              {columnItems.map((item) => {
                const id = getItemId(item);
                return (
                  <li
                    key={id}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData(DRAG_MIME, id);
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    className="cursor-grab rounded-xl bg-white p-3 shadow-xs ring-1 ring-border transition-shadow hover:shadow-md active:cursor-grabbing"
                  >
                    {renderCard(item)}
                  </li>
                );
              })}
              {columnItems.length === 0 && (
                <li className="grid h-20 place-items-center rounded-xl border border-dashed border-border text-xs text-ink-subtle">
                  Drop here
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
