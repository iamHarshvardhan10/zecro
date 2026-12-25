"use client";

import Link from "next/link";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApiData } from "@/hooks/useApiData";
import { adminApi } from "@/lib/adminApi";

import { LoadState, fmtDateTime } from "./adminFormat";

const ACTION = {
  signed_in: { label: "Signed in", tone: "success" },
  sign_in_failed: { label: "Failed sign-in", tone: "danger" },
  opened_organization: { label: "Opened organization", tone: "info" },
} as const;

export function LogView() {
  const { data, error } = useApiData(adminApi.log);
  if (!data) return <LoadState error={error} />;

  return (
    <>
      <PageHeader title="Admin log" description="The last 200 sign-ins and organizations opened. A failed sign-in you don’t recognise means someone is trying your account." />
      <div className="overflow-x-auto rounded-2xl border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Admin</TableHead>
              <TableHead>What</TableHead>
              <TableHead>Address</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((e) => (
              <TableRow key={e.id}>
                <TableCell>{fmtDateTime(e.createdAt)}</TableCell>
                <TableCell>{e.admin.name}</TableCell>
                <TableCell>
                  <StatusPill {...ACTION[e.action]} />{" "}
                  {e.organizationId && (
                    <Link href={`/admin/organizations/${e.organizationId}`} className="text-ink underline-offset-4 hover:underline">
                      {e.target}
                    </Link>
                  )}
                </TableCell>
                <TableCell className="text-ink-muted">{e.ip ?? "Unknown"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
