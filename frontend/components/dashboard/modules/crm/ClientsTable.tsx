"use client";

import { Mail, Trash2 } from "lucide-react";
import { useState } from "react";

import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { RowActions } from "@/components/dashboard/common/RowActions";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { CLIENT_STATUS } from "@/constants/dashboard/status";
import { formatCurrency, formatDate } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { removeClient, selectClients } from "@/redux/slices/crmSlice";
import type { Client, ClientStatus } from "@/types/dashboard";

type Filter = "all" | ClientStatus;

export function ClientsTable() {
  const dispatch = useAppDispatch();
  const clients = useAppSelector(selectClients);
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = filter === "all" ? clients : clients.filter((client) => client.status === filter);

  const columns: Column<Client>[] = [
    {
      id: "client",
      header: "Client",
      sortKey: "name",
      cell: (client) => (
        <div className="flex items-center gap-3">
          <UserAvatar name={client.name} />
          <div>
            <p className="font-medium">{client.name}</p>
            <p className="text-xs text-ink-subtle">{client.email}</p>
          </div>
        </div>
      ),
    },
    { id: "company", header: "Company", sortKey: "company", cell: (client) => client.company },
    { id: "industry", header: "Industry", sortKey: "industry", cell: (client) => client.industry, className: "hidden lg:table-cell" },
    { id: "status", header: "Status", sortKey: "status", cell: (client) => <StatusPill {...CLIENT_STATUS[client.status]} /> },
    { id: "owner", header: "Owner", sortKey: "owner", cell: (client) => client.owner, className: "hidden md:table-cell" },
    { id: "since", header: "Client since", sortKey: "createdAt", cell: (client) => formatDate(client.createdAt), className: "hidden xl:table-cell" },
    {
      id: "ltv",
      header: "Lifetime value",
      sortKey: "lifetimeValue",
      align: "right",
      cell: (client) => formatCurrency(client.lifetimeValue),
    },
    {
      id: "actions",
      header: "",
      align: "right",
      className: "w-12",
      cell: (client) => (
        <RowActions
          actions={[
            { label: "Send email", icon: Mail, onSelect: () => window.open(`mailto:${client.email}`) },
            { label: "Delete client", icon: Trash2, destructive: true, onSelect: () => dispatch(removeClient(client.id)) },
          ]}
        />
      ),
    },
  ];

  const count = (status: ClientStatus) => clients.filter((client) => client.status === status).length;

  return (
    <DataTable
      data={filtered}
      columns={columns}
      getRowId={(client) => client.id}
      searchKeys={["name", "company", "email", "industry"]}
      searchPlaceholder="Search clients…"
      initialSort={{ key: "lifetimeValue", direction: "desc" }}
      toolbar={
        <FilterTabs<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: clients.length },
            { value: "active", label: "Active", count: count("active") },
            { value: "inactive", label: "Inactive", count: count("inactive") },
            { value: "churned", label: "Churned", count: count("churned") },
          ]}
        />
      }
    />
  );
}
