"use client";

import {
  Boxes,
  Contact,
  FilePen,
  FileText,
  FolderKanban,
  ListChecks,
  Loader2,
  Receipt,
  Search,
  Target,
  UserRound,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DASHBOARD_NAV } from "@/constants/dashboard/navigation";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useOpenLink } from "@/hooks/useLinkParam";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { SearchGroup, SearchGroupKey } from "@/types/search";

const MIN_LENGTH = 2;

const ICONS: Record<SearchGroupKey, LucideIcon> = {
  clients: Contact,
  deals: Target,
  proposals: FileText,
  invoices: Receipt,
  projects: FolderKanban,
  tasks: ListChecks,
  people: UserRound,
  documents: FilePen,
  inventory: Boxes,
  meetings: Video,
};

type Row = { id: string; title: string; subtitle: string | null; href: string; icon: LucideIcon };
type Section = { key: string; label: string; rows: Row[] };

const pagesMatching = (q: string): Row[] =>
  DASHBOARD_NAV.flatMap((group) => group.items)
    .filter((item) => item.title.toLowerCase().startsWith(q.toLowerCase()))
    .map((item) => ({ id: item.href, title: item.title, subtitle: null, href: item.href, icon: item.icon }));

/** The search in the top bar: finds records across the modules the member can open. Also Ctrl/Cmd + K. */
export function GlobalSearch() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex h-8 w-8 items-center justify-center gap-2 rounded-lg text-sm text-ink-subtle transition-colors outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 md:w-64 md:justify-start md:border md:border-input md:bg-surface md:px-2.5"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="hidden min-w-0 flex-1 truncate text-left md:block">Search anything…</span>
        <kbd className="hidden rounded border border-border bg-white px-1.5 font-sans text-[10px] leading-4 md:block">Ctrl K</kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[8vh] max-h-[80vh] translate-y-0 grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0 sm:max-w-xl">
          {open && <SearchPanel onClose={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const openLink = useOpenLink();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [result, setResult] = useState<{ q: string; groups: SearchGroup[]; error: string | null }>({ q: "", groups: [], error: null });

  const q = query.trim();
  const settled = useDebouncedValue(q, 200);

  useEffect(() => {
    if (settled.length < MIN_LENGTH) return;
    let cancelled = false;
    api.search(settled).then(
      (groups) => !cancelled && setResult({ q: settled, groups, error: null }),
      (err) => !cancelled && setResult({ q: settled, groups: [], error: err instanceof Error ? err.message : "Search failed" }),
    );
    return () => {
      cancelled = true;
    };
  }, [settled]);

  const ready = q.length >= MIN_LENGTH;
  // Until the answer for the current words arrives, the previous results stay, dimmed and not selectable.
  const stale = ready && result.q !== q;

  const sections = useMemo<Section[]>(() => {
    if (!ready) return [];
    const pages = pagesMatching(q);
    return [
      ...(pages.length ? [{ key: "pages", label: "Pages", rows: pages }] : []),
      ...result.groups.map((g) => ({ key: g.key, label: g.label, rows: g.items.map((i) => ({ ...i, icon: ICONS[g.key] ?? Search })) })),
    ];
  }, [ready, q, result.groups]);
  const rows = sections.flatMap((s) => s.rows.map((row) => ({ id: `search-${s.key}-${row.id}`, row })));
  const current = Math.min(active, rows.length - 1);

  const go = (href: string) => {
    onClose();
    openLink(href);
  };

  const move = (to: number) => {
    if (!rows.length) return;
    const next = (to + rows.length) % rows.length;
    setActive(next);
    document.getElementById(rows[next].id)?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Enter while an input method is composing a word belongs to the keyboard, not to us.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(current + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(current - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!stale && rows[current]) go(rows[current].row.href);
    }
  };

  return (
    <>
      <DialogTitle className="sr-only">Search</DialogTitle>
      <DialogDescription className="sr-only">Find clients, deals, invoices, projects, tasks, people and more</DialogDescription>
      <div className="flex h-12 items-center gap-2.5 border-b border-border pr-11 pl-4">
        {stale ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-ink-subtle" aria-hidden />
        ) : (
          <Search className="size-4 shrink-0 text-ink-subtle" aria-hidden />
        )}
        <input
          type="text"
          enterKeyHint="go"
          autoComplete="off"
          maxLength={100}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search clients, invoices, projects, people…"
          role="combobox"
          aria-label="Search"
          aria-expanded={rows.length > 0}
          aria-controls="search-results"
          aria-autocomplete="list"
          aria-activedescendant={rows[current]?.id}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-subtle sm:text-sm"
        />
      </div>

      <div id="search-results" role="listbox" aria-label="Search results" aria-busy={stale} className="overflow-y-auto overscroll-contain p-2">
        {!ready ? (
          <p className="px-2 py-8 text-center text-sm text-ink-subtle">Type at least {MIN_LENGTH} letters.</p>
        ) : result.error && !stale ? (
          <p role="alert" className="m-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {result.error}
          </p>
        ) : !rows.length ? (
          <p className="px-2 py-8 text-center text-sm break-words text-ink-subtle">{stale ? "Searching…" : `Nothing found for “${q}”.`}</p>
        ) : null}

        {sections.map((section) => (
          <div key={section.key} role="group" aria-label={section.label} className={cn("pb-1", stale && section.key !== "pages" && "opacity-50")}>
            <p className="px-2 pt-2 pb-1 text-xs font-medium text-ink-subtle">{section.label}</p>
            {section.rows.map((row) => {
              const id = `search-${section.key}-${row.id}`;
              const selected = rows[current]?.id === id;
              return (
                <div
                  key={row.id}
                  id={id}
                  role="option"
                  aria-selected={selected}
                  onMouseMove={() => !selected && setActive(rows.findIndex((r) => r.id === id))}
                  onClick={() => go(row.href)}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2", selected && "bg-surface")}
                >
                  <row.icon className="size-4 shrink-0 text-ink-subtle" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{row.title}</span>
                    {row.subtitle && <span className="block truncate text-xs text-ink-subtle">{row.subtitle}</span>}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
