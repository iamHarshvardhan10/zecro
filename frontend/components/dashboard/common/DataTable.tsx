"use client";

import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Search,
} from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDataTable, type SortState } from "@/hooks/useDataTable";
import { cn } from "@/lib/utils";

import { EmptyState } from "./EmptyState";

export type Column<T> = {
  id: string;
  header: string;
  /** Render function for the cell. */
  cell: (row: T) => ReactNode;
  /** Field used for sorting. Leave out to make the column unsortable. */
  sortKey?: keyof T;
  align?: "left" | "right";
  className?: string;
};

type DataTableProps<T> = {
  data: T[];
  columns: Column<T>[];
  getRowId: (row: T) => string;
  searchKeys?: (keyof T)[];
  searchPlaceholder?: string;
  /** Extra controls rendered next to the search box (filters, buttons). */
  toolbar?: ReactNode;
  pageSize?: number;
  initialSort?: SortState<T>;
  emptyTitle?: string;
};

export function DataTable<T>({
  data,
  columns,
  getRowId,
  searchKeys,
  searchPlaceholder = "Search…",
  toolbar,
  pageSize,
  initialSort,
  emptyTitle = "No results found",
}: DataTableProps<T>) {
  const table = useDataTable({ data, searchKeys, pageSize, initialSort });

  const firstRow = table.total === 0 ? 0 : (table.page - 1) * table.pageSize + 1;
  const lastRow = Math.min(table.page * table.pageSize, table.total);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {searchKeys && searchKeys.length > 0 ? (
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-subtle" />
            <Input
              value={table.query}
              onChange={(event) => table.setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Search table"
              className="h-9 rounded-lg pl-8"
            />
          </div>
        ) : (
          <span />
        )}
        {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        <Table>
          <TableHeader className="bg-surface/70">
            <TableRow className="hover:bg-transparent">
              {columns.map((column) => {
                const isSorted = table.sort?.key === column.sortKey;
                const SortIcon = !isSorted
                  ? ChevronsUpDown
                  : table.sort?.direction === "asc"
                    ? ArrowUp
                    : ArrowDown;

                return (
                  <TableHead
                    key={column.id}
                    className={cn(
                      "h-10 text-xs font-normal text-ink-muted",
                      column.align === "right" && "text-right",
                      column.className,
                    )}
                    aria-sort={
                      isSorted
                        ? table.sort?.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                  >
                    {column.sortKey ? (
                      <button
                        type="button"
                        onClick={() => table.toggleSort(column.sortKey as keyof T)}
                        className={cn(
                          "inline-flex items-center gap-1 hover:text-ink",
                          column.align === "right" && "flex-row-reverse",
                        )}
                      >
                        {column.header}
                        <SortIcon className="size-3" aria-hidden />
                      </button>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>

          <TableBody>
            {table.rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length}>
                  <EmptyState title={emptyTitle} description="Try a different search or filter." />
                </TableCell>
              </TableRow>
            ) : (
              table.rows.map((row) => (
                <TableRow key={getRowId(row)}>
                  {columns.map((column) => (
                    <TableCell
                      key={column.id}
                      className={cn(
                        "py-3 text-ink",
                        column.align === "right" && "text-right",
                        column.className,
                      )}
                    >
                      {column.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-xs text-ink-muted">
        <p>
          Showing {firstRow}–{lastRow} of {table.total}
        </p>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous page"
            disabled={table.page <= 1}
            onClick={() => table.setPage(table.page - 1)}
          >
            <ChevronLeft />
          </Button>
          <span className="px-2">
            Page {table.page} of {table.pageCount}
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next page"
            disabled={table.page >= table.pageCount}
            onClick={() => table.setPage(table.page + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
