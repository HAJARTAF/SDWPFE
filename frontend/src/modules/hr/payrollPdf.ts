import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { HrPayroll } from "@/lib/api";

type PayslipLine = NonNullable<HrPayroll["lines"]>[number];

function formatMoney(amount: number, currency = "USD") {
  try {
    return amount.toLocaleString(undefined, { style: "currency", currency });
  } catch {
    return amount.toLocaleString(undefined, { style: "currency", currency: "USD" });
  }
}

export function downloadEmployeePayslip(opts: {
  companyName: string;
  payroll: HrPayroll;
  line: PayslipLine;
  currency?: string;
}) {
  const { companyName, payroll, line, currency = "USD" } = opts;
  const doc = new jsPDF();
  const [year, month] = payroll.period.split("-");

  doc.setFontSize(16);
  doc.text(companyName, 14, 18);
  doc.setFontSize(12);
  doc.text("PAYSLIP", 14, 28);
  doc.setFontSize(10);
  doc.text(`Period: ${month}/${year}`, 14, 36);
  doc.text(`Employee: ${line.employeeName ?? "—"}`, 14, 44);
  doc.text(`Status: ${line.status ?? payroll.status ?? "pending"}`, 14, 52);

  autoTable(doc, {
    startY: 60,
    head: [["Item", "Amount"]],
    body: [
      ["Base salary", formatMoney(line.baseSalary ?? 0, currency)],
      ["Bonus", formatMoney(line.bonus ?? 0, currency)],
      ["Overtime", formatMoney(line.overtime ?? 0, currency)],
      ["Deductions", `−${formatMoney(line.deductions ?? 0, currency)}`],
      ["Taxes", `−${formatMoney(line.taxes ?? 0, currency)}`],
      ["Net salary", formatMoney(line.netPay ?? 0, currency)],
    ],
  });

  const y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  doc.text("Authorized HR signature: ____________________", 14, y + 16);

  doc.save(`payslip-${payroll.period}-${line.employeeName ?? "employee"}.pdf`.replace(/\s+/g, "-"));
}

export function downloadPayrollReport(opts: {
  companyName: string;
  payroll: HrPayroll;
  currency?: string;
}) {
  const { companyName, payroll, currency = "USD" } = opts;
  const doc = new jsPDF({ orientation: "landscape" });
  const [year, month] = payroll.period.split("-");

  doc.setFontSize(14);
  doc.text(`${companyName} — Payroll report`, 14, 16);
  doc.setFontSize(10);
  doc.text(`Period: ${month}/${year} · Status: ${payroll.status}`, 14, 24);

  autoTable(doc, {
    startY: 30,
    head: [["Employee", "Base", "Bonus", "Overtime", "Deductions", "Taxes", "Net", "Status"]],
    body: (payroll.lines ?? []).map((line) => [
      line.employeeName ?? "—",
      formatMoney(line.baseSalary ?? 0, currency),
      formatMoney(line.bonus ?? 0, currency),
      formatMoney(line.overtime ?? 0, currency),
      formatMoney(line.deductions ?? 0, currency),
      formatMoney(line.taxes ?? 0, currency),
      formatMoney(line.netPay ?? 0, currency),
      line.status ?? "pending",
    ]),
    foot: [["Total", "", "", "", "", "", formatMoney(payroll.totalAmount ?? 0, currency), ""]],
  });

  doc.save(`payroll-report-${payroll.period}.pdf`);
}
