"use client";

import { getHTMLFromFragment, type Editor } from "@tiptap/react";
import { BookmarkPlus, Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { ProposalSection } from "@/types/proposals";

/**
 * The proposal content library inside the document editor: insert a saved section at the cursor, or
 * save the selected text (with its formatting) as a new section.
 */
export function ProposalSectionsPanel({ editor, editable }: { editor: Editor | null; editable: boolean }) {
  const canView = usePermission("proposals.view");
  const canSave = usePermission("proposals.view", "proposals.manage");
  const [sections, setSections] = useState<ProposalSection[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!canView) return;
    let cancelled = false;
    api.proposalSections().then(
      (list) => !cancelled && setSections(list),
      () => !cancelled && setSections([]),
    );
    return () => {
      cancelled = true;
    };
  }, [canView]);

  if (!canView) return null;

  const selectedHtml = () => {
    if (!editor) return "";
    const { from, to } = editor.state.selection;
    if (from === to) return "";
    return getHTMLFromFragment(editor.state.doc.slice(from, to).content, editor.schema);
  };

  const save = async () => {
    const html = selectedHtml();
    if (!html) return setMessage("Select the text to save first");
    if (!title.trim()) return setMessage("Give the section a name");
    try {
      const s = await api.createProposalSection({ title: title.trim(), content: html });
      setSections((list) => [...(list ?? []), s].sort((a, b) => a.title.localeCompare(b.title)));
      setTitle("");
      setSaving(false);
      setMessage(`Saved “${s.title}” to the library`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Couldn’t save it");
    }
  };

  return (
    <section className="grid gap-2">
      <div>
        <h3 className="text-sm font-medium text-ink">Sections</h3>
        <p className="mt-0.5 text-xs text-ink-muted">Reusable content from Proposals → Content library. Click in the page, then insert.</p>
      </div>
      {!sections ? (
        <p className="text-xs text-ink-subtle">Loading…</p>
      ) : sections.length === 0 ? (
        <p className="text-xs text-ink-subtle">No sections yet.</p>
      ) : (
        <ul className="grid gap-1">
          {sections.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-2.5 py-1.5">
              <span className="truncate text-sm">{s.title}</span>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Insert ${s.title}`}
                disabled={!editable || !editor}
                onClick={() => editor?.chain().focus().insertContent(s.content).run()}
              >
                <Plus />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editable && canSave && (
        saving ? (
          <div className="grid gap-1.5 rounded-lg border border-dashed border-border p-2">
            <Input className="h-8" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="Name, e.g. About us" autoFocus />
            <div className="flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => setSaving(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={() => void save()}>
                Save
              </Button>
            </div>
          </div>
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="justify-self-start"
            onClick={() => {
              setMessage(selectedHtml() ? null : "Select some text in the page first");
              if (selectedHtml()) setSaving(true);
            }}
          >
            <BookmarkPlus /> Save selection as a section
          </Button>
        )
      )}
      {message && <p className="text-xs text-ink-muted">{message}</p>}
    </section>
  );
}
