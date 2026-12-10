"use client";

import { UserPlus } from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { useAppSelector } from "@/redux/hooks";
import { selectEmployees } from "@/redux/slices/hrSlice";

type Role = "admin" | "manager" | "member" | "viewer";

const ROLES: { value: Role; label: string }[] = [
  { value: "admin", label: "Admin" },
  { value: "manager", label: "Manager" },
  { value: "member", label: "Member" },
  { value: "viewer", label: "Viewer" },
];

const ROLE_PERMISSIONS: Record<Role, string> = {
  admin: "Full access, billing and user management",
  manager: "Manage clients, projects, invoices and approvals",
  member: "Work on assigned projects and tasks",
  viewer: "Read-only access to dashboards and reports",
};

export function TeamSettings() {
  const employees = useAppSelector(selectEmployees);
  const [roles, setRoles] = useState<Record<string, Role>>(() =>
    Object.fromEntries(
      employees.map((e, index) => [e.id, index === 0 ? "admin" : index < 3 ? "manager" : "member"]),
    ),
  );

  return (
    <SectionCard
      title="Team & roles"
      description="Control who can see and change what"
      action={
        <Button size="sm" variant="outline">
          <UserPlus /> Invite
        </Button>
      }
    >
      <ul className="divide-y divide-border">
        {employees.map((employee) => {
          const role = roles[employee.id] ?? "member";
          return (
            <li key={employee.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <UserAvatar name={employee.name} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-ink">{employee.name}</p>
                <p className="truncate text-xs text-ink-muted">{ROLE_PERMISSIONS[role]}</p>
              </div>
              <SelectField<Role>
                aria-label={`Role for ${employee.name}`}
                value={role}
                onChange={(value) => setRoles((prev) => ({ ...prev, [employee.id]: value }))}
                options={ROLES}
                className="w-32"
              />
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
