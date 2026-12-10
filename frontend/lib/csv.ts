type Row = Record<string, unknown>;

/** Escapes a value for CSV (quotes, commas, new lines). */
function escapeCell(value: unknown) {
  const text = Array.isArray(value) ? value.join("; ") : value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: readonly object[]) {
  if (rows.length === 0) return "";
  const records = rows as readonly Row[];
  const headers = Object.keys(records[0]);
  const lines = records.map((row) => headers.map((key) => escapeCell(row[key])).join(","));
  return [headers.join(","), ...lines].join("\n");
}

/** Triggers a browser download of `rows` as a CSV file. Client-side only. */
export function downloadCsv(filename: string, rows: readonly object[]) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
