"use client";

import { Copy, Download, FilePen, FilePlus2, LayoutTemplate, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { RowActions } from "@/components/dashboard/common/RowActions";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { formatTimestamp } from "@/lib/format";
import type { DocumentCategory, DocumentSummary, TemplateSummary } from "@/types/documents";

import { CATEGORY_META, CATEGORY_OPTIONS, DOCUMENT_STATUS_META, errorMessage } from "./documentOptions";
import { NewDocumentDialog } from "./NewDocumentDialog";
import { NewTemplateDialog } from "./NewTemplateDialog";

type Tab = "documents" | "templates";
type CategoryFilter = DocumentCategory | "all";

type Row = DocumentSummary & { templateName: string; categoryLabel: string; sentAt: string };

type Pending =
  | { kind: "document"; item: DocumentSummary }
  | { kind: "template"; item: TemplateSummary };

const loadDocuments = () => api.documents();
const loadTemplates = () => api.documentTemplates();

export function DocumentsView() {
  const router = useRouter();
  const params = useSearchParams();
  const tab: Tab = params.get("tab") === "templates" ? "templates" : "documents";
  const canManage = usePermission("documents.manage");

  const documents = useApiData(loadDocuments);
  const templates = useApiData(loadTemplates);
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [newDocOpen, setNewDocOpen] = useState(false);
  const [newDocTemplate, setNewDocTemplate] = useState<string | undefined>(undefined);
  const [newTemplateOpen, setNewTemplateOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setTab = (next: Tab) => router.replace(next === "templates" ? "/dashboard/documents?tab=templates" : "/dashboard/documents");

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const startDocument = (templateId?: string) => {
    setNewDocTemplate(templateId);
    setNewDocOpen(true);
  };

  const rows: Row[] = useMemo(
    () =>
      (documents.data ?? [])
        .filter((d) => category === "all" || d.category === category)
        .map((d) => ({
          ...d,
          templateName: d.template?.name ?? "",
          categoryLabel: CATEGORY_META[d.category].label,
          sentAt: d.lastSentAt ?? "",
        })),
    [documents.data, category],
  );

  const shownTemplates = (templates.data ?? []).filter((t) => category === "all" || t.category === category);

  const columns: Column<Row>[] = [
    {
      id: "title",
      header: "Document",
      sortKey: "title",
      cell: (d) => (
        <Link href={`/dashboard/documents/${d.id}`} className="font-medium text-ink hover:underline">
          {d.title}
        </Link>
      ),
    },
    { id: "category", header: "Type", sortKey: "categoryLabel", cell: (d) => <StatusPill {...CATEGORY_META[d.category]} /> },
    {
      id: "template",
      header: "Template",
      sortKey: "templateName",
      className: "hidden lg:table-cell",
      cell: (d) => <span className="text-ink-muted">{d.templateName || "—"}</span>,
    },
    { id: "status", header: "Status", sortKey: "status", cell: (d) => <StatusPill {...DOCUMENT_STATUS_META[d.status]} /> },
    {
      id: "sent",
      header: "Last sent",
      sortKey: "sentAt",
      className: "hidden md:table-cell",
      cell: (d) => (d.lastSentAt ? formatTimestamp(d.lastSentAt) : "—"),
    },
    {
      id: "updated",
      header: "Updated",
      sortKey: "updatedAt",
      className: "hidden md:table-cell",
      cell: (d) => formatTimestamp(d.updatedAt),
    },
    {
      id: "actions",
      header: "",
      align: "right",
      cell: (d) => (
        <RowActions
          label={`Actions for ${d.title}`}
          actions={[
            { label: canManage ? "Open & edit" : "Open", icon: FilePen, onSelect: () => router.push(`/dashboard/documents/${d.id}`) },
            { label: "Download PDF", icon: Download, onSelect: () => void run(() => api.downloadDocument(d.id, "pdf")) },
            { label: "Download Word", icon: Download, onSelect: () => void run(() => api.downloadDocument(d.id, "docx")) },
            ...(canManage
              ? [
                  {
                    label: "Duplicate",
                    icon: Copy,
                    onSelect: () =>
                      void run(async () => {
                        const copy = await api.duplicateDocument(d.id);
                        router.push(`/dashboard/documents/${copy.id}`);
                      }),
                  },
                  { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setToDelete({ kind: "document", item: d }) },
                ]
              : []),
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Documents"
        description="Design your own proposal, salary slip and letter templates, fill them in and email them as PDF and Word."
        actions={
          canManage && (
            <>
              <Button variant="outline" className="rounded-full" onClick={() => setNewTemplateOpen(true)}>
                <LayoutTemplate /> New template
              </Button>
              <Button className="rounded-full" onClick={() => startDocument()}>
                <Plus /> New document
              </Button>
            </>
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: "documents", label: "Documents", count: documents.data?.length },
            { value: "templates", label: "Templates", count: templates.data?.length },
          ]}
        />
        <SelectField
          value={category}
          onChange={setCategory}
          options={[{ value: "all" as const, label: "All types" }, ...CATEGORY_OPTIONS]}
          aria-label="Filter by type"
          className="w-44"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}

      {tab === "documents" ? (
        documents.error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{documents.error}</p>
        ) : documents.loading ? (
          <Skeleton className="h-64 rounded-2xl" />
        ) : (documents.data ?? []).length === 0 ? (
          <div className="rounded-2xl border border-border bg-white">
            <EmptyState
              icon={FilePen}
              title="No documents yet"
              description="Create one from a template, start from a blank page, or import a Word file you already use."
              action={
                canManage && (
                  <Button size="sm" className="mt-2 rounded-full" onClick={() => startDocument()}>
                    <Plus /> New document
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <DataTable
            data={rows}
            columns={columns}
            getRowId={(d) => d.id}
            searchKeys={["title", "templateName", "categoryLabel"]}
            searchPlaceholder="Search documents…"
            initialSort={{ key: "updatedAt", direction: "desc" }}
            emptyTitle="No documents of this type"
          />
        )
      ) : templates.error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{templates.error}</p>
      ) : templates.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : shownTemplates.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState
            icon={LayoutTemplate}
            title={(templates.data ?? []).length ? "No templates of this type" : "Make your first template"}
            description="Start from a ready-made design (proposal, quotation, salary slip, offer letter) or upload your current Word file, then make it look like your organization."
            action={
              canManage && (
                <Button size="sm" className="mt-2 rounded-full" onClick={() => setNewTemplateOpen(true)}>
                  <Plus /> New template
                </Button>
              )
            }
          />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shownTemplates.map((t) => (
            <li key={t.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/dashboard/documents/templates/${t.id}`}
                    className="block truncate font-medium text-ink hover:underline"
                  >
                    {t.name}
                  </Link>
                  <div className="mt-1.5">
                    <StatusPill {...CATEGORY_META[t.category]} />
                  </div>
                </div>
                <RowActions
                  label={`Actions for ${t.name}`}
                  actions={[
                    {
                      label: canManage ? "Edit design" : "Open",
                      icon: Pencil,
                      onSelect: () => router.push(`/dashboard/documents/templates/${t.id}`),
                    },
                    { label: "Preview PDF", icon: Download, onSelect: () => void run(() => api.downloadDocumentTemplate(t.id, "pdf")) },
                    ...(canManage
                      ? [
                          {
                            label: "Duplicate",
                            icon: Copy,
                            onSelect: () =>
                              void run(async () => {
                                await api.duplicateDocumentTemplate(t.id);
                                templates.reload();
                              }),
                          },
                          { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setToDelete({ kind: "template", item: t }) },
                        ]
                      : []),
                  ]}
                />
              </div>
              <p className="line-clamp-2 min-h-10 text-sm text-ink-muted">{t.description || "No description."}</p>
              <p className="text-xs text-ink-subtle">
                {t.fieldCount} field{t.fieldCount === 1 ? "" : "s"} · used {t.documentCount} time
                {t.documentCount === 1 ? "" : "s"} · updated {formatTimestamp(t.updatedAt)}
              </p>
              {canManage && (
                <Button variant="outline" size="sm" className="mt-auto self-start rounded-full" onClick={() => startDocument(t.id)}>
                  <FilePlus2 /> Create document
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <NewDocumentDialog
        open={newDocOpen}
        onOpenChange={setNewDocOpen}
        templateId={newDocTemplate}
      />
      <NewTemplateDialog open={newTemplateOpen} onOpenChange={setNewTemplateOpen} />

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={toDelete?.kind === "template" ? "Delete template?" : "Delete document?"}
        description={
          toDelete?.kind === "template"
            ? `“${toDelete.item.name}” will be deleted. Documents already made from it are kept.`
            : `“${toDelete?.item.title ?? ""}” and its send history will be deleted. This can’t be undone.`
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!toDelete) return;
          if (toDelete.kind === "template") {
            await api.deleteDocumentTemplate(toDelete.item.id);
            templates.reload();
          } else {
            await api.deleteDocument(toDelete.item.id);
            documents.reload();
          }
        }}
      />
    </>
  );
}
