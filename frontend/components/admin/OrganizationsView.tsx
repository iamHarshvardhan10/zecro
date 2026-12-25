"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs, type FilterOption } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { adminApi } from "@/lib/adminApi";
import type { AdminOrganizationList, OrganizationView } from "@/types/admin";

import { LoadState, SubscriptionPill, fmtAgo, fmtDate, plural } from "./adminFormat";

const VIEWS: FilterOption<OrganizationView>[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New (30 days)" },
  { value: "trial_ending", label: "Trial ending" },
  { value: "trial_ended", label: "Trial ended" },
  { value: "quiet", label: "Gone quiet" },
];
const ANY_PLAN = "any";

export function OrganizationsView() {
  const viewParam = useSearchParams().get("view");
  const [view, setView] = useState<OrganizationView>(VIEWS.find((v) => v.value === viewParam)?.value ?? "all");
  const [plan, setPlan] = useState(ANY_PLAN);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminOrganizationList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = useDebouncedValue(search.trim(), 300);

  useEffect(() => {
    let cancelled = false;
    adminApi.organizations({ q, plan: plan === ANY_PLAN ? "" : plan, view, page }).then(
      (result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
      },
      (err) => !cancelled && setError(err instanceof Error ? err.message : "Could not load the organizations"),
    );
    return () => {
      cancelled = true;
    };
  }, [q, plan, view, page]);

  return (
    <>
      <PageHeader title="Organizations" description={data ? plural(data.total, "organization") : undefined} />
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          aria-label="Search organizations"
          placeholder="Search by name or owner…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="h-9 w-full sm:w-64"
        />
        <SelectField
          aria-label="Plan"
          value={plan}
          onChange={(v) => {
            setPlan(v);
            setPage(1);
          }}
          options={[{ value: ANY_PLAN, label: "Any plan" }, ...(data?.plans ?? []).map((p) => ({ value: p.code, label: p.name }))]}
          className="w-36"
        />
        <FilterTabs
          options={VIEWS}
          value={view}
          onChange={(v) => {
            setView(v);
            setPage(1);
          }}
        />
      </div>

      {error || !data ? (
        <LoadState error={error} />
      ) : data.organizations.length === 0 ? (
        <EmptyState title="No organizations match" />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Members</TableHead>
                <TableHead>Last login</TableHead>
                <TableHead>Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.organizations.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link href={`/admin/organizations/${o.id}`} className="font-medium text-ink underline-offset-4 hover:underline">
                      {o.name}
                    </Link>
                    <p className="text-xs text-ink-muted">{o.owner?.email ?? "No owner"}</p>
                  </TableCell>
                  <TableCell>{o.plan.name}</TableCell>
                  <TableCell>
                    <SubscriptionPill org={o} />
                  </TableCell>
                  <TableCell className="text-right">
                    {o.members}
                    {o.plan.maxMembers !== null && <span className="text-ink-subtle"> / {o.plan.maxMembers}</span>}
                  </TableCell>
                  <TableCell>{fmtAgo(o.lastLoginAt)}</TableCell>
                  <TableCell>{fmtDate(o.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {data && data.pages > 1 && (
        <div className="flex items-center justify-end gap-3 text-xs text-ink-muted">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          Page {data.page} of {data.pages}
          <Button variant="outline" size="sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </>
  );
}
