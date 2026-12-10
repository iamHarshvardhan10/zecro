import type { ReactNode } from "react";
import { Plus } from "lucide-react";

import { MockWindow } from "./MockWindow";
import { StatusBadge } from "./StatusBadge";

const STAGES = ["Prospecting", "Qualified", "Discovery", "Proposal sent", "Negotiation"];
const ACTIVE_STAGE_INDEX = 3;

const DETAILS = [
  { label: "Project ID", value: "#8241" },
  { label: "Owner", value: "Ethan Parker" },
  { label: "Start date", value: "Mar 12, 2026" },
  { label: "Probability", value: "70%" },
];

const FINANCE = [
  { label: "Contract value", value: "$48,000" },
  { label: "Invoiced", value: "$12,500" },
  { label: "Outstanding", value: "$35,500" },
];

const ACTIVITY = [
  { who: "Olivia Brown", what: "uploaded a new file", when: "2h ago" },
  { who: "Ethan Parker", what: "moved deal to Proposal sent", when: "Yesterday" },
  { who: "Mia Turner", what: "added a note", when: "2 days ago" },
];

const CONTACTS = [
  { name: "Ethan Parker", role: "Primary contact", email: "ethan@acme.co" },
  { name: "Ryan Cooper", role: "Finance", email: "ryan@acme.co" },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="font-medium">{title}</p>
      {children}
    </div>
  );
}

function KeyValueGrid({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[9px] text-ink-subtle">{item.label}</dt>
          <dd className="font-medium">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProjectDetailsMock() {
  return (
    <MockWindow
      title="Project details"
      className="min-h-[340px] md:min-h-[400px]"
      actions={
        <span className="rounded-md bg-ink px-2.5 py-1 text-[10px] text-white">Save</span>
      }
    >
      <div className="grid gap-4 md:grid-cols-[1fr_200px]">
        <div className="space-y-3">
          <div className="flex gap-1">
            {["Overview", "Tasks", "Notes"].map((tab, index) => (
              <span
                key={tab}
                className={
                  index === 0
                    ? "rounded-md bg-surface px-2 py-1 font-medium"
                    : "px-2 py-1 text-ink-muted"
                }
              >
                {tab}
              </span>
            ))}
          </div>

          <Section title="Stages">
            <div className="flex flex-wrap gap-1.5">
              {STAGES.map((stage, index) => (
                <StatusBadge
                  key={stage}
                  tone={index <= ACTIVE_STAGE_INDEX ? "info" : "neutral"}
                >
                  {stage}
                </StatusBadge>
              ))}
            </div>
          </Section>

          <Section title="Details">
            <KeyValueGrid items={DETAILS} />
          </Section>

          <Section title="Finance">
            <KeyValueGrid items={FINANCE} />
          </Section>

          <Section title="Activity">
            <ul className="space-y-1.5">
              {ACTIVITY.map((item) => (
                <li key={item.who + item.when} className="flex justify-between gap-2">
                  <span>
                    <span className="font-medium">{item.who}</span>{" "}
                    <span className="text-ink-muted">{item.what}</span>
                  </span>
                  <span className="shrink-0 text-ink-subtle">{item.when}</span>
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <div className="hidden space-y-3 md:block">
          <div className="flex items-center justify-between">
            <p className="font-medium">Contacts</p>
            <Plus className="size-3 text-ink-subtle" />
          </div>
          {CONTACTS.map((contact) => (
            <div key={contact.name} className="rounded-lg border border-border p-2.5">
              <p className="mb-1.5 text-[9px] text-ink-subtle">{contact.role}</p>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-full bg-brand-purple-soft" />
                <div>
                  <p className="font-medium">{contact.name}</p>
                  <p className="text-[9px] text-ink-subtle">{contact.email}</p>
                </div>
              </div>
            </div>
          ))}
          <div className="rounded-lg border border-border p-2.5">
            <p className="mb-1.5 text-[9px] text-ink-subtle">Company</p>
            <p className="font-medium">Acme Studio</p>
            <p className="text-[9px] text-ink-subtle">acme.co</p>
          </div>
        </div>
      </div>
    </MockWindow>
  );
}
