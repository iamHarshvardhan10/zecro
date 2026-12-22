import { mergeAttributes, Node, type Extensions } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Image } from "@tiptap/extension-image";
import { TableCell, TableHeader, TableKit } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { Placeholder } from "@tiptap/extensions";
import { StarterKit } from "@tiptap/starter-kit";

// The editor's schema. What it writes must stay within the server's sanitizer allowlist
// (backend/src/utils/documentHtml.js) or it is dropped on save.

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    field: {
      /** Inserts a fill-in field at the cursor. */
      insertField: (attrs: { key: string; label: string }) => ReturnType;
      /** Replaces fields with their values (as text, keeping the formatting around them). */
      fillFields: (values: Record<string, string>) => ReturnType;
      /** Changes the label shown on every field with this key. */
      relabelField: (key: string, label: string) => ReturnType;
      /** Deletes every field with this key. */
      removeField: (key: string) => ReturnType;
    };
    pageBreak: {
      setPageBreak: () => ReturnType;
    };
  }
}

/** <span data-field="client_name" data-label="Client name">[Client name]</span> */
export const FieldNode = Node.create({
  name: "field",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      key: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-field") ?? "",
        renderHTML: (attrs) => ({ "data-field": attrs.key }),
      },
      label: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-label") || el.getAttribute("data-field") || "",
        renderHTML: (attrs) => ({ "data-label": attrs.label }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-field]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), `[${node.attrs.label || node.attrs.key}]`];
  },

  renderText({ node }) {
    return `[${node.attrs.label || node.attrs.key}]`;
  },

  addCommands() {
    return {
      insertField:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),

      fillFields:
        (values) =>
        ({ state, tr, dispatch }) => {
          const targets: { node: PmNode; pos: number }[] = [];
          state.doc.descendants((node, pos) => {
            if (node.type.name === this.name && values[node.attrs.key]) targets.push({ node, pos });
          });
          if (!targets.length) return false;
          if (dispatch) {
            const { hardBreak } = state.schema.nodes;
            // From the end, so earlier positions stay valid.
            for (const { node, pos } of targets.reverse()) {
              const content: PmNode[] = [];
              values[node.attrs.key].split(/\r?\n/).forEach((line, i) => {
                if (i && hardBreak) content.push(hardBreak.create(null, null, node.marks));
                if (line) content.push(state.schema.text(line, node.marks));
              });
              tr.replaceWith(pos, pos + node.nodeSize, content);
            }
          }
          return true;
        },

      relabelField:
        (key, label) =>
        ({ state, tr, dispatch }) => {
          let changed = false;
          state.doc.descendants((node, pos) => {
            if (node.type.name === this.name && node.attrs.key === key && node.attrs.label !== label) {
              // TipTap dispatches tr itself when the command runs (dispatch is only a flag here).
              if (dispatch) tr.setNodeMarkup(pos, undefined, { ...node.attrs, label });
              changed = true;
            }
          });
          return changed;
        },

      removeField:
        (key) =>
        ({ state, tr, dispatch }) => {
          const positions: { pos: number; size: number }[] = [];
          state.doc.descendants((node, pos) => {
            if (node.type.name === this.name && node.attrs.key === key) positions.push({ pos, size: node.nodeSize });
          });
          if (!positions.length) return false;
          if (dispatch) for (const { pos, size } of positions.reverse()) tr.delete(pos, pos + size);
          return true;
        },
    };
  },
});

/** Forces a new page in the PDF and the Word file (Ctrl/Cmd + Enter). */
export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  selectable: true,

  parseHTML() {
    return [{ tag: 'div[data-type="page-break"]' }];
  },

  renderHTML() {
    return ["div", { "data-type": "page-break", style: "page-break-after: always; break-after: page" }];
  },

  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ chain }) =>
          chain().insertContent([{ type: this.name }, { type: "paragraph" }]).run(),
    };
  },

  addKeyboardShortcuts() {
    return { "Mod-Enter": () => this.editor.commands.setPageBreak() };
  },
});

// Table cells: shading and "no borders" (for layout tables such as letterheads and salary slips).
const cellAttributes = {
  backgroundColor: {
    default: null as string | null,
    parseHTML: (el: HTMLElement) => el.style.backgroundColor || null,
    renderHTML: (attrs: Record<string, unknown>) =>
      attrs.backgroundColor ? { style: `background-color: ${attrs.backgroundColor}` } : {},
  },
  borders: {
    default: null as string | null,
    parseHTML: (el: HTMLElement) => (el.style.borderStyle === "none" || el.style.border === "none" ? "none" : null),
    renderHTML: (attrs: Record<string, unknown>) =>
      attrs.borders === "none" ? { style: "border: none", "data-borders": "none" } : {},
  },
};

const DocTableCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellAttributes };
  },
});

const DocTableHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellAttributes };
  },
});

export function documentExtensions({ placeholder }: { placeholder?: string } = {}): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      code: false,
      codeBlock: false,
      link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
    }),
    TextStyleKit,
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    Image.configure({
      inline: true,
      allowBase64: true,
      resize: { enabled: true, alwaysPreserveAspectRatio: true, minWidth: 16, minHeight: 16 },
    }),
    TableKit.configure({
      table: { resizable: true, cellMinWidth: 32, lastColumnResizable: false },
      tableCell: false,
      tableHeader: false,
    }),
    DocTableCell,
    DocTableHeader,
    Placeholder.configure({ placeholder: placeholder ?? "" }),
    FieldNode,
    PageBreak,
  ];
}
