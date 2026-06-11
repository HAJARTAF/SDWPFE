import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiClientError, type HrEmployee, type HrPayroll } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import { notify } from "@/lib/feedback";
import { downloadEmployeePayslip, downloadPayrollReport } from "@/modules/hr/payrollPdf";

type PaymentDraft = {
  baseSalary: string;
  monthlyBonus: string;
  monthlyDeductions: string;
  currency: string;
  paymentNotes: string;
};

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

function emptyDraft(emp?: HrEmployee): PaymentDraft {
  return {
    baseSalary: String(emp?.baseSalary ?? 0),
    monthlyBonus: String(emp?.monthlyBonus ?? 0),
    monthlyDeductions: String(emp?.monthlyDeductions ?? 0),
    currency: emp?.currency ?? "USD",
    paymentNotes: emp?.paymentNotes ?? "",
  };
}

function netFromDraft(d: PaymentDraft) {
  const base = Number(d.baseSalary) || 0;
  const bonus = Number(d.monthlyBonus) || 0;
  const cuts = Number(d.monthlyDeductions) || 0;
  return Math.max(0, base + bonus - cuts);
}

function formatMoney(amount: number, currency: string) {
  try {
    return amount.toLocaleString(undefined, { style: "currency", currency: currency || "USD" });
  } catch {
    return amount.toLocaleString(undefined, { style: "currency", currency: "USD" });
  }
}

function lineStatusLabel(status?: string) {
  if (status === "paid") return "Paid";
  if (status === "pending" || status === "generated" || status === "draft") return "Pending";
  return status ?? "Pending";
}

export function HrPayroll({ workspaceId }: { workspaceId: string }) {
  const now = new Date();
  const [payroll, setPayroll] = useState<HrPayroll[]>([]);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [drafts, setDrafts] = useState<Record<string, PaymentDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [payrollMonth, setPayrollMonth] = useState(now.getMonth() + 1);
  const [payrollYear, setPayrollYear] = useState(now.getFullYear());
  const [markingKey, setMarkingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ payroll: rows }, { employees: em }] = await Promise.all([
        api.hr.listPayroll(workspaceId),
        api.hr.listEmployees(workspaceId, { forEvaluation: "true" }),
      ]);
      setPayroll(rows);
      setEmployees(em);
      const next: Record<string, PaymentDraft> = {};
      for (const e of em) next[e.id] = emptyDraft(e);
      setDrafts(next);
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not load payroll data");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "active" || !e.status),
    [employees],
  );

  function updateDraft(employeeId: string, patch: Partial<PaymentDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [employeeId]: { ...prev[employeeId], ...patch },
    }));
  }

  async function savePayment(employeeId: string) {
    const d = drafts[employeeId];
    if (!d) return;
    setSavingId(employeeId);
    try {
      await api.hr.updateEmployee(workspaceId, employeeId, {
        baseSalary: Number(d.baseSalary) || 0,
        monthlyBonus: Number(d.monthlyBonus) || 0,
        monthlyDeductions: Number(d.monthlyDeductions) || 0,
        currency: d.currency.trim() || "USD",
        paymentNotes: d.paymentNotes.trim(),
      });
      notify.success("Payment settings saved");
      await load();
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not save payment settings");
    } finally {
      setSavingId(null);
    }
  }

  async function generate() {
    setBusy(true);
    try {
      await api.hr.generatePayroll(workspaceId, { month: payrollMonth, year: payrollYear });
      notify.success(`Payroll generated for ${payrollMonth}/${payrollYear}`);
      await load();
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not generate payroll");
    } finally {
      setBusy(false);
    }
  }

  async function markLinePaid(
    payrollId: string,
    lineId: string | undefined,
    employeeId: string | undefined,
  ) {
    const key = `${payrollId}:${lineId ?? employeeId}`;
    setMarkingKey(key);
    try {
      await api.hr.markPayrollPaid(workspaceId, payrollId, { lineId, employeeId });
      notify.success("Employee marked as paid");
      await load();
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not mark payroll as paid");
    } finally {
      setMarkingKey(null);
    }
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="Payroll"
        description="Monthly payroll only. Generate by month/year, mark each employee paid individually, and export payslips."
      />

      <Panel title="Employee payment settings">
        {activeEmployees.length === 0 ? (
          <HrEmpty message="No employees yet. Add workspace members with the Employee role first." />
        ) : (
          <div className="space-y-6">
            {activeEmployees.map((emp) => {
              const d = drafts[emp.id] ?? emptyDraft(emp);
              const net = netFromDraft(d);
              return (
                <div key={emp.id} className="rounded-lg border border-border p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">{emp.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {emp.position || emp.email || "—"}
                      </p>
                    </div>
                    <p className="text-sm font-medium tabular-nums">
                      Net: {formatMoney(net, d.currency)}
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                      <Label htmlFor={`salary-${emp.id}`}>Base salary</Label>
                      <Input
                        id={`salary-${emp.id}`}
                        type="number"
                        min={0}
                        step="0.01"
                        value={d.baseSalary}
                        onChange={(ev) => updateDraft(emp.id, { baseSalary: ev.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`bonus-${emp.id}`}>Bonus</Label>
                      <Input
                        id={`bonus-${emp.id}`}
                        type="number"
                        min={0}
                        step="0.01"
                        value={d.monthlyBonus}
                        onChange={(ev) => updateDraft(emp.id, { monthlyBonus: ev.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`cuts-${emp.id}`}>Deductions</Label>
                      <Input
                        id={`cuts-${emp.id}`}
                        type="number"
                        min={0}
                        step="0.01"
                        value={d.monthlyDeductions}
                        onChange={(ev) =>
                          updateDraft(emp.id, { monthlyDeductions: ev.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`currency-${emp.id}`}>Currency</Label>
                      <Input
                        id={`currency-${emp.id}`}
                        value={d.currency}
                        onChange={(ev) =>
                          updateDraft(emp.id, { currency: ev.target.value.toUpperCase() })
                        }
                        placeholder="USD"
                        maxLength={8}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor={`notes-${emp.id}`}>Payment notes</Label>
                    <Textarea
                      id={`notes-${emp.id}`}
                      rows={2}
                      value={d.paymentNotes}
                      onChange={(ev) => updateDraft(emp.id, { paymentNotes: ev.target.value })}
                    />
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    disabled={savingId === emp.id}
                    onClick={() => savePayment(emp.id)}
                  >
                    {savingId === emp.id ? "Saving…" : "Save payment settings"}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel title="Generate monthly payroll">
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <div className="space-y-1">
            <Label htmlFor="payroll-month">Month</Label>
            <select
              id="payroll-month"
              className="flex h-9 w-40 rounded-md border border-input bg-background px-3 text-sm"
              value={payrollMonth}
              onChange={(e) => setPayrollMonth(Number(e.target.value))}
            >
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="payroll-year">Year</Label>
            <Input
              id="payroll-year"
              type="number"
              min={2000}
              max={2100}
              className="w-28"
              value={payrollYear}
              onChange={(e) => setPayrollYear(Number(e.target.value) || payrollYear)}
            />
          </div>
        </div>
        <Button onClick={generate} disabled={busy || activeEmployees.length === 0}>
          {busy ? "Generating…" : "Generate payroll"}
        </Button>
      </Panel>

      <Panel title="Payroll runs">
        {payroll.length === 0 ? (
          <HrEmpty message="No payroll generated yet." />
        ) : (
          <ul className="space-y-4">
            {payroll.map((p) => (
              <li key={p.id} className="rounded-lg border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{p.period}</p>
                    <p className="text-sm text-muted-foreground">
                      {p.status} · {formatMoney(p.totalAmount ?? 0, "USD")}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => downloadPayrollReport({ companyName: "Company", payroll: p })}
                  >
                    Download report (PDF)
                  </Button>
                </div>
                {p.lines?.length ? (
                  <ul className="mt-3 space-y-2 text-sm">
                    {p.lines.map((line, i) => {
                      const lineKey = `${p.id}:${line.id ?? line.employeeId ?? i}`;
                      const isPaid = line.status === "paid";
                      return (
                        <li key={line.id ?? i} className="rounded-md bg-muted/40 p-3 space-y-2">
                          <div className="flex flex-wrap justify-between gap-2 font-medium">
                            <span>{line.employeeName}</span>
                            <span className="tabular-nums">
                              {formatMoney(line.netPay ?? 0, "USD")} ·{" "}
                              {lineStatusLabel(line.status)}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Base {formatMoney(line.baseSalary ?? 0, "USD")}
                            {" · "}
                            Bonus +{formatMoney(line.bonus ?? 0, "USD")}
                            {" · "}
                            OT +{formatMoney(line.overtime ?? 0, "USD")}
                            {" · "}
                            Deductions −{formatMoney(line.deductions ?? 0, "USD")}
                            {" · "}
                            Taxes −{formatMoney(line.taxes ?? 0, "USD")}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {!isPaid ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={markingKey === lineKey}
                                onClick={() => markLinePaid(p.id, line.id, line.employeeId)}
                              >
                                {markingKey === lineKey ? "Updating…" : "Mark paid"}
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                downloadEmployeePayslip({
                                  companyName: "Company",
                                  payroll: p,
                                  line,
                                })
                              }
                            >
                              Payslip (PDF)
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
