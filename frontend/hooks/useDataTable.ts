"use client";

import { useMemo, useState } from "react";

import { useDebouncedValue } from "./useDebouncedValue";

export type SortDirection = "asc" | "desc";

export type SortState<T> = {
  key: keyof T;
  direction: SortDirection;
} | null;

type UseDataTableOptions<T> = {
  data: T[];
  /** Fields the search box matches against. */
  searchKeys?: (keyof T)[];
  pageSize?: number;
  initialSort?: SortState<T>;
};

function compare(a: unknown, b: unknown) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a ?? "").localeCompare(String(b ?? ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

/**
 * Client-side search, sorting and pagination for table data.
 * Keeps all table behaviour out of the presentational DataTable component.
 */
export function useDataTable<T>({
  data,
  searchKeys = [],
  pageSize = 8,
  initialSort = null,
}: UseDataTableOptions<T>) {
  const [query, setQueryState] = useState("");
  const [sort, setSort] = useState<SortState<T>>(initialSort);
  const [page, setPage] = useState(1);
  const debouncedQuery = useDebouncedValue(query);
  // Search keys are configuration: freeze them so callers can pass inline arrays.
  const [keys] = useState(searchKeys);

  const filtered = useMemo(() => {
    const term = debouncedQuery.trim().toLowerCase();
    if (!term || keys.length === 0) return data;
    return data.filter((row) =>
      keys.some((key) => String(row[key] ?? "").toLowerCase().includes(term)),
    );
  }, [data, debouncedQuery, keys]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const direction = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => compare(a[sort.key], b[sort.key]) * direction);
  }, [filtered, sort]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  // Clamp instead of resetting in an effect, so shrinking data never shows an empty page.
  const currentPage = Math.min(page, pageCount);
  const rows = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSort = (key: keyof T) => {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  };

  const setQuery = (value: string) => {
    setQueryState(value);
    setPage(1);
  };

  return {
    rows,
    total: sorted.length,
    query,
    setQuery,
    sort,
    toggleSort,
    page: currentPage,
    pageCount,
    pageSize,
    setPage,
  };
}

export type DataTableState<T> = ReturnType<typeof useDataTable<T>>;
