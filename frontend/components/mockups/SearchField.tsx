import { Search } from "lucide-react";

export function SearchField({ placeholder = "Search" }: { placeholder?: string }) {
  return (
    <div className="flex h-6 items-center gap-1.5 rounded-md border border-border px-2 text-[10px] text-ink-subtle">
      <Search className="size-3" />
      {placeholder}
    </div>
  );
}
