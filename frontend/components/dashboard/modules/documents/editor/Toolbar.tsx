"use client";

import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  ChevronDown,
  Eraser,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Redo2,
  Rows3,
  SeparatorHorizontal,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { FONT_OPTIONS, FONT_SIZES, fontLabel } from "./fonts";
import { imageFromFile } from "./imageFile";

const TEXT_COLORS = [
  "#000000", "#434343", "#666666", "#999999", "#cccccc", "#ffffff",
  "#b91c1c", "#c2410c", "#a16207", "#15803d", "#0f766e", "#1d4ed8",
  "#6b3fa0", "#9d2f72", "#1f2937", "#7c2d12", "#14532d", "#1e3a8a",
];

const FILL_COLORS = [
  "#fef2f2", "#ffedd5", "#fef9c3", "#dcfce7", "#ccfbf1", "#dbeafe",
  "#efe1fd", "#fde8f4", "#f1fbcf", "#e3efff", "#f4f4f2", "#e5e7eb",
  "#fca5a5", "#fdba74", "#fde047", "#86efac", "#93c5fd", "#c4b5fd",
];

const LINE_HEIGHTS = ["1", "1.15", "1.5", "2", "2.5"];

const BLOCKS = [
  { value: "p", label: "Normal text", className: "text-sm" },
  { value: "h1", label: "Heading 1", className: "text-xl font-bold" },
  { value: "h2", label: "Heading 2", className: "text-lg font-bold" },
  { value: "h3", label: "Heading 3", className: "text-base font-bold" },
  { value: "h4", label: "Heading 4", className: "text-sm font-bold" },
] as const;

type ToolbarProps = {
  editor: Editor | null;
  /** Extra controls at the end (insert field, page setup…). */
  children?: ReactNode;
  onError: (message: string) => void;
};

/** "14pt" | "18.67px" → "14" (points). */
function pointSize(value: unknown): string {
  if (typeof value !== "string" || !value) return "11";
  const n = parseFloat(value);
  if (Number.isNaN(n)) return "11";
  const pt = value.endsWith("px") ? n * 0.75 : n;
  return String(Math.round(pt * 2) / 2);
}

export function Toolbar({ editor, children, onError }: ToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const style = e.getAttributes("textStyle");
      const level = ([1, 2, 3, 4] as const).find((l) => e.isActive("heading", { level: l }));
      return {
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        strike: e.isActive("strike"),
        bullet: e.isActive("bulletList"),
        ordered: e.isActive("orderedList"),
        link: e.isActive("link"),
        inTable: e.isActive("table"),
        inList: e.isActive("listItem"),
        align: (["center", "right", "justify"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
        block: level ? (`h${level}` as const) : ("p" as const),
        fontFamily: style.fontFamily as string | undefined,
        fontSize: style.fontSize as string | undefined,
        color: style.color as string | undefined,
        backgroundColor: style.backgroundColor as string | undefined,
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
        canMerge: e.can().mergeCells(),
        canSplit: e.can().splitCell(),
      };
    },
  });

  const [linkOpen, setLinkOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const disabled = !editor || !state;
  const chain = () => editor!.chain().focus();

  const setBlock = (value: string) => {
    if (value === "p") chain().setParagraph().run();
    else chain().setHeading({ level: Number(value.slice(1)) as 1 | 2 | 3 | 4 }).run();
  };

  const insertImage = async (file: File | undefined) => {
    if (!file || !editor) return;
    try {
      const { src, width } = await imageFromFile(file);
      chain().setImage({ src, width }).run();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Couldn't add the image");
    }
  };

  const block = BLOCKS.find((b) => b.value === state?.block) ?? BLOCKS[0];

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex flex-wrap items-center gap-0.5 border-b border-border bg-white px-2 py-1.5"
      // Keep the text selection while clicking buttons.
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) e.preventDefault();
      }}
    >
      <Tool icon={Undo2} label="Undo (Ctrl+Z)" disabled={disabled || !state.canUndo} onClick={() => chain().undo().run()} />
      <Tool icon={Redo2} label="Redo (Ctrl+Y)" disabled={disabled || !state.canRedo} onClick={() => chain().redo().run()} />
      <Divider />

      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          render={<Button variant="ghost" size="sm" className="w-32 justify-between font-normal" />}
        >
          <span className="truncate">{block.label}</span>
          <ChevronDown className="opacity-50" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-48">
          {BLOCKS.map((b) => (
            <DropdownMenuItem key={b.value} onClick={() => setBlock(b.value)} className={b.className}>
              {b.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          render={<Button variant="ghost" size="sm" className="w-36 justify-between font-normal" />}
        >
          <span className="truncate" style={{ fontFamily: state?.fontFamily }}>
            {fontLabel(state?.fontFamily)}
          </span>
          <ChevronDown className="opacity-50" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-80 w-56">
          {FONT_OPTIONS.map((font) => (
            <DropdownMenuItem
              key={font.label}
              onClick={() => chain().setFontFamily(font.value).run()}
              style={{ fontFamily: font.value }}
            >
              {font.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          render={<Button variant="ghost" size="sm" className="w-16 justify-between font-normal tabular-nums" />}
          aria-label="Font size"
        >
          {pointSize(state?.fontSize)}
          <ChevronDown className="opacity-50" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-80 w-24">
          {FONT_SIZES.map((size) => (
            <DropdownMenuItem key={size} onClick={() => chain().setFontSize(`${size}pt`).run()} className="tabular-nums">
              {size}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Divider />

      <Tool icon={Bold} label="Bold (Ctrl+B)" active={state?.bold} disabled={disabled} onClick={() => chain().toggleBold().run()} />
      <Tool icon={Italic} label="Italic (Ctrl+I)" active={state?.italic} disabled={disabled} onClick={() => chain().toggleItalic().run()} />
      <Tool icon={Underline} label="Underline (Ctrl+U)" active={state?.underline} disabled={disabled} onClick={() => chain().toggleUnderline().run()} />
      <Tool icon={Strikethrough} label="Strikethrough" active={state?.strike} disabled={disabled} onClick={() => chain().toggleStrike().run()} />

      <ColorMenu
        icon={Baseline}
        label="Text colour"
        colors={TEXT_COLORS}
        current={state?.color}
        disabled={disabled}
        onPick={(c) => chain().setColor(c).run()}
        onClear={() => chain().unsetColor().run()}
      />
      <ColorMenu
        icon={Highlighter}
        label="Highlight"
        colors={FILL_COLORS}
        current={state?.backgroundColor}
        disabled={disabled}
        onPick={(c) => chain().setBackgroundColor(c).run()}
        onClear={() => chain().unsetBackgroundColor().run()}
      />
      <Divider />

      <Tool icon={AlignLeft} label="Align left" active={state?.align === "left"} disabled={disabled} onClick={() => chain().setTextAlign("left").run()} />
      <Tool icon={AlignCenter} label="Centre" active={state?.align === "center"} disabled={disabled} onClick={() => chain().setTextAlign("center").run()} />
      <Tool icon={AlignRight} label="Align right" active={state?.align === "right"} disabled={disabled} onClick={() => chain().setTextAlign("right").run()} />
      <Tool icon={AlignJustify} label="Justify" active={state?.align === "justify"} disabled={disabled} onClick={() => chain().setTextAlign("justify").run()} />

      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          render={<Button variant="ghost" size="icon-sm" aria-label="Line spacing" />}
        >
          <Rows3 />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-36">
          {LINE_HEIGHTS.map((lh) => (
            <DropdownMenuItem key={lh} onClick={() => chain().setLineHeight(lh).run()}>
              {lh} line spacing
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => chain().unsetLineHeight().run()}>Default</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Divider />

      <Tool icon={List} label="Bulleted list" active={state?.bullet} disabled={disabled} onClick={() => chain().toggleBulletList().run()} />
      <Tool icon={ListOrdered} label="Numbered list" active={state?.ordered} disabled={disabled} onClick={() => chain().toggleOrderedList().run()} />
      <Tool icon={IndentDecrease} label="Decrease indent" disabled={disabled || !state.inList} onClick={() => chain().liftListItem("listItem").run()} />
      <Tool icon={IndentIncrease} label="Increase indent" disabled={disabled || !state.inList} onClick={() => chain().sinkListItem("listItem").run()} />
      <Divider />

      <Tool icon={Link2} label="Link" active={state?.link} disabled={disabled} onClick={() => setLinkOpen(true)} />
      <Tool icon={ImagePlus} label="Picture" disabled={disabled} onClick={() => fileInput.current?.click()} />
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="hidden"
        onChange={(e) => {
          void insertImage(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          render={
            <Button
              variant="ghost"
              size="sm"
              aria-label="Table"
              className={cn("px-1.5", state?.inTable && "bg-brand-purple-soft text-ink")}
            />
          }
        >
          <Table2 />
          <ChevronDown className="opacity-50" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Insert table</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-44">
              {[
                [2, 2],
                [3, 3],
                [4, 3],
                [2, 5],
                [4, 6],
              ].map(([cols, rows]) => (
                <DropdownMenuItem
                  key={`${cols}x${rows}`}
                  onClick={() => chain().insertTable({ rows, cols, withHeaderRow: true }).run()}
                >
                  {cols} columns × {rows} rows
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem onClick={() => chain().insertTable({ rows: 2, cols: 2, withHeaderRow: false }).run()}>
                Layout table (no header)
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {state?.inTable && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => chain().addRowBefore().run()}>Insert row above</DropdownMenuItem>
              <DropdownMenuItem onClick={() => chain().addRowAfter().run()}>Insert row below</DropdownMenuItem>
              <DropdownMenuItem onClick={() => chain().addColumnBefore().run()}>Insert column left</DropdownMenuItem>
              <DropdownMenuItem onClick={() => chain().addColumnAfter().run()}>Insert column right</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={!state.canMerge} onClick={() => chain().mergeCells().run()}>
                Merge cells
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!state.canSplit} onClick={() => chain().splitCell().run()}>
                Split cell
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => chain().toggleHeaderRow().run()}>Header row on / off</DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Cell shading</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-auto p-2">
                  <Swatches
                    colors={FILL_COLORS}
                    onPick={(c) => chain().setCellAttribute("backgroundColor", c).run()}
                  />
                  <DropdownMenuItem className="mt-1" onClick={() => chain().setCellAttribute("backgroundColor", null).run()}>
                    No shading
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem onClick={() => chain().setCellAttribute("borders", "none").run()}>
                Hide cell borders
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => chain().setCellAttribute("borders", null).run()}>
                Show cell borders
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => chain().deleteRow().run()}>
                Delete row
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => chain().deleteColumn().run()}>
                Delete column
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => chain().deleteTable().run()}>
                Delete table
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Tool icon={Minus} label="Horizontal line" disabled={disabled} onClick={() => chain().setHorizontalRule().run()} />
      <Tool icon={SeparatorHorizontal} label="Page break (Ctrl+Enter)" disabled={disabled} onClick={() => chain().setPageBreak().run()} />
      <Tool icon={Eraser} label="Clear formatting" disabled={disabled} onClick={() => chain().unsetAllMarks().clearNodes().run()} />

      {children && (
        <>
          <Divider />
          {children}
        </>
      )}

      <LinkDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        initial={(editor?.getAttributes("link").href as string | undefined) ?? ""}
        onSave={(url) => {
          if (!editor) return;
          if (!url) chain().extendMarkRange("link").unsetLink().run();
          else chain().extendMarkRange("link").setLink({ href: url }).run();
        }}
      />
    </div>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-border" />;
}

export function Tool({
  icon: Icon,
  label,
  active,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            aria-pressed={active ?? undefined}
            disabled={disabled}
            onClick={onClick}
            className={cn(active && "bg-brand-purple-soft text-ink hover:bg-brand-purple-soft")}
          />
        }
      >
        <Icon />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function Swatches({ colors, onPick }: { colors: string[]; onPick: (color: string) => void }) {
  return (
    <div className="grid grid-cols-6 gap-1">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={c}
          title={c}
          onClick={() => onPick(c)}
          className="size-6 rounded-md ring-1 ring-black/10 transition hover:scale-110"
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}

function ColorMenu({
  icon: Icon,
  label,
  colors,
  current,
  disabled,
  onPick,
  onClear,
}: {
  icon: LucideIcon;
  label: string;
  colors: string[];
  current?: string;
  disabled?: boolean;
  onPick: (color: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const pick = (c: string) => {
    onPick(c);
    setOpen(false);
  };
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        disabled={disabled}
        render={<Button variant="ghost" size="icon-sm" aria-label={label} className="relative" />}
      >
        <Icon />
        <span
          aria-hidden
          className="absolute inset-x-1.5 bottom-0.5 h-1 rounded-full ring-1 ring-black/10"
          style={{ backgroundColor: current ?? "transparent" }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto p-2">
        <Swatches colors={colors} onPick={pick} />
        <div className="mt-2 flex items-center gap-2">
          <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted">
            <input
              type="color"
              className="size-5 cursor-pointer rounded border-0 bg-transparent p-0"
              defaultValue={current?.startsWith("#") ? current : "#000000"}
              onChange={(e) => onPick(e.target.value)}
            />
            Custom…
          </label>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onClear();
              setOpen(false);
            }}
          >
            Reset
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LinkDialog({
  open,
  onOpenChange,
  initial,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: string;
  onSave: (url: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && <LinkForm initial={initial} onOpenChange={onOpenChange} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  );
}

function LinkForm({
  initial,
  onOpenChange,
  onSave,
}: {
  initial: string;
  onOpenChange: (open: boolean) => void;
  onSave: (url: string) => void;
}) {
  const [url, setUrl] = useState(initial);
  const save = (value: string) => {
    const trimmed = value.trim();
    const normalized = !trimmed || /^(https?:|mailto:|tel:)/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    onSave(normalized);
    onOpenChange(false);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(url);
      }}
      className="grid gap-4"
    >
      <DialogHeader>
        <DialogTitle>Link</DialogTitle>
        <DialogDescription>Select text first, then add the web address it should open.</DialogDescription>
      </DialogHeader>
      <Input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com" />
      <DialogFooter>
        {initial && (
          <Button type="button" variant="outline" onClick={() => save("")}>
            Remove link
          </Button>
        )}
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  );
}
