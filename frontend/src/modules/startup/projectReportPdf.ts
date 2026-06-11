import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { StartupProjectReport } from "@/lib/api";

export function downloadProjectReportPdf(report: StartupProjectReport) {
  const doc = new jsPDF();
  const p = report.project;
  doc.setFontSize(16);
  doc.text(`Project report: ${p.title}`, 14, 18);
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date(report.generatedAt).toLocaleString()}`, 14, 26);
  if (report.team?.name) doc.text(`Team: ${report.team.name}`, 14, 32);

  let y = 40;
  doc.setFontSize(12);
  doc.text("Summary", 14, y);
  y += 6;
  doc.setFontSize(10);
  doc.text(`Tasks: ${report.tasks.done}/${report.tasks.total} done`, 14, y);
  y += 5;
  doc.text(`Sprints: ${report.sprints.completed}/${report.sprints.total} completed`, 14, y);
  y += 5;
  doc.text(`Roadmap avg progress: ${report.roadmap.avgProgress}%`, 14, y);
  y += 5;
  doc.text(`Open bugs: ${report.bugs.open}/${report.bugs.total}`, 14, y);
  y += 8;

  if (report.kpis.length) {
    autoTable(doc, {
      startY: y,
      head: [["KPI", "Value"]],
      body: report.kpis.map((k) => [k.metricName, String(k.metricValue)]),
    });
    y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20;
    y += 8;
  }

  if (report.tasks.items.length) {
    autoTable(doc, {
      startY: y,
      head: [["Task", "Status", "Priority"]],
      body: report.tasks.items.slice(0, 25).map((t) => [t.title, t.status, t.priority ?? ""]),
    });
  }

  doc.save(`project-report-${p.id}.pdf`);
}
