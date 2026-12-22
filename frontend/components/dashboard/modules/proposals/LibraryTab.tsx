"use client";

import { BookOpen, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FormField } from "@/components/dashboard/common/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import type { ProposalSection } from "@/types/proposals";

import "../documents/editor/document.css";
import { Banner } from "../inventory/shared";
import { errorMessage, fmtDate } from "./proposalOptions";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Plain text → paragraphs (blank line = new paragraph, line break kept). */
const textToHtml = (t: string) =>
  t
    .trim()
    .split(/\n{2,}/)
    .map((para) => `<p>${esc(para).replace(/\n/g, "<br>")}</p>`)
    .join("");

export function LibraryTab({ canManage }: { canManage: boolean }) {
  const { data, error, reload } = useApiData(api.proposalSections);
  const [editing, setEditing] = useState<ProposalSection | "new" | null>(null);
  const [deleting, setDeleting] = useState<ProposalSection | null>(null);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-60 rounded-2xl" />;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-ink-muted">
          Sections you reuse in many proposals: About us, Our process, Case studies, Team, Terms. Insert them from the “Sections” panel when editing a
          proposal’s text. To keep formatting, select text in a proposal and use “Save selection as a section”.
        </p>
        {canManage && (
          <Button size="sm" className="rounded-full" onClick={() => setEditing("new")}>
            <Plus /> New section
          </Button>
        )}
      </div>
      {data.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState icon={BookOpen} title="No sections yet" description="Add your About us and standard terms once, then insert them into any proposal." />
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {data.map((s) => (
            <article key={s.id} className="grid gap-2 rounded-2xl border border-border bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-medium">{s.title}</h3>
                  <p className="text-xs text-ink-subtle">
                    Updated {fmtDate(s.updatedAt)}
                    {s.createdBy ? ` · by ${s.createdBy.name}` : ""}
                  </p>
                </div>
                {canManage && (
                  <span className="flex gap-1">
                    <Button size="icon-sm" variant="ghost" aria-label={`Edit ${s.title}`} onClick={() => setEditing(s)}>
                      <Pencil />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Delete ${s.title}`} onClick={() => setDeleting(s)}>
                      <Trash2 />
                    </Button>
                  </span>
                )}
              </div>
              {/* Sanitized by the server when saved. */}
              <div className="doc max-h-48 overflow-hidden text-sm text-ink-muted [mask-image:linear-gradient(to_bottom,black_70%,transparent)]" dangerouslySetInnerHTML={{ __html: s.content }} />
            </article>
          ))}
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-2xl">
          {editing !== null && (
            <SectionForm
              section={editing === "new" ? null : editing}
              onCancel={() => setEditing(null)}
              onSaved={() => {
                setEditing(null);
                reload();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.title ?? ""}”?`}
        description="Proposals that already contain it keep their copy."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await api.deleteProposalSection(deleting.id);
          reload();
        }}
      />
    </div>
  );
}

function SectionForm({ section, onCancel, onSaved }: { section: ProposalSection | null; onCancel: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(section?.title ?? "");
  const [text, setText] = useState("");
  const [replace, setReplace] = useState(!section);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) return setError("Give the section a name");
        if (replace && !text.trim()) return setError("Write the section’s text");
        setPending(true);
        setError(null);
        try {
          if (section) await api.updateProposalSection(section.id, { title: title.trim(), ...(replace ? { content: textToHtml(text) } : {}) });
          else await api.createProposalSection({ title: title.trim(), content: textToHtml(text) });
          onSaved();
        } catch (err) {
          setError(errorMessage(err));
          setPending(false);
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>{section ? `Edit “${section.title}”` : "New section"}</DialogTitle>
        <DialogDescription>Plain text here; leave a blank line between paragraphs. For headings, lists or tables, save formatted text from a proposal instead.</DialogDescription>
      </DialogHeader>
      <FormField id="sec-title" label="Name">
        <Input id="sec-title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. About us" autoFocus />
      </FormField>
      {section && !replace ? (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setReplace(true)}>
          Replace the text
        </Button>
      ) : (
        <FormField id="sec-text" label="Text" hint={section ? "Replaces the current content (its formatting too)" : undefined}>
          <Textarea id="sec-text" rows={10} value={text} onChange={(e) => setText(e.target.value)} />
        </FormField>
      )}
      {error && <Banner tone="error">{error}</Banner>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
