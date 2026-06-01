import type { MarketingReport } from "@/lib/api";

export function openReportPdfPreview(report: MarketingReport) {
  const sections = report.sections as
    | Record<string, { title?: string; body?: string; items?: string[]; table?: unknown[] }>
    | undefined;
  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; padding: 40px; color: #111; max-width: 800px; margin: 0 auto; }
    h1 { font-size: 22px; margin-bottom: 8px; }
    h2 { font-size: 14px; margin-top: 24px; color: #444; text-transform: uppercase; letter-spacing: 0.05em; }
    p, li { font-size: 13px; line-height: 1.5; }
    .meta { color: #666; font-size: 12px; margin-bottom: 32px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
    th { background: #f5f5f5; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(report.title)}</h1>
  <p class="meta">${escapeHtml(report.kind)} report · ${report.source === "auto" ? "Auto-generated" : "Uploaded"} · ${new Date().toLocaleDateString()}</p>
  ${
    sections
      ? Object.entries(sections)
          .map(([key, sec]) => renderSection(key, sec as Parameters<typeof renderSection>[1]))
          .join("")
      : `<p>${escapeHtml(report.description ?? "No content")}</p>`
  }
  <script>window.onload = () => { window.print(); }</script>
</body>
</html>`;

  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderSection(
  _key: string,
  sec: {
    title?: string;
    body?: string;
    items?: string[];
    table?: Array<{ label?: string; allocated?: number; spent?: number }>;
  },
) {
  let inner = "";
  if (sec.body) inner += `<p>${escapeHtml(sec.body)}</p>`;
  if (sec.items?.length)
    inner += `<ul>${sec.items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
  if (Array.isArray(sec.table) && sec.table.length) {
    const rows = sec.table as Array<{
      label?: string;
      departmentKey?: string;
      allocated?: number;
      spent?: number;
      remaining?: number;
    }>;
    inner += `<table><thead><tr><th>Department</th><th>Allocated</th><th>Spent</th><th>Remaining</th></tr></thead><tbody>`;
    for (const r of rows) {
      inner += `<tr><td>${escapeHtml(r.label ?? r.departmentKey ?? "")}</td><td>$${(r.allocated ?? 0).toLocaleString()}</td><td>$${(r.spent ?? 0).toLocaleString()}</td><td>$${(r.remaining ?? 0).toLocaleString()}</td></tr>`;
    }
    inner += `</tbody></table>`;
  }
  return `<h2>${escapeHtml(sec.title ?? _key)}</h2>${inner}`;
}
