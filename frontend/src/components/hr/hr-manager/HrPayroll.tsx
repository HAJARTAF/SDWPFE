import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiClientError, type HrEmployee, type HrPayroll } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import { toast } from "sonner";

type PaymentDraft = {
  baseSalary: string;
  monthlyBonus: string;
  monthlyDeductions: string;
  currency: string;
  paymentNotes: string;
};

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

export function HrPayroll({ workspaceId }: { workspaceId: string }) {
  const [payroll, setPayroll] = useState<HrPayroll[]>([]);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [drafts, setDrafts] = useState<Record<string, PaymentDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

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
      const msg = e instanceof ApiClientError ? e.message : "Could not load payroll data";
      toast.error(msg);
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
      toast.success("Payment settings saved");
      await load();
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not save payment settings";
      toast.error(msg);
    } finally {
      setSavingId(null);
    }
  }

  async function generate() {
    setBusy(true);
    try {
      await api.hr.generatePayroll(workspaceId, {});
      toast.success("Payroll generated for current month");
      await load();
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not generate payroll";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function markPaid(id: string) {
    try {
      await api.hr.markPayrollPaid(workspaceId, id);
      toast.success("Marked as paid");
      await load();
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not update payroll";
      toast.error(msg);
    }
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="Payroll & payments"
        description="Assign each employee's salary, bonuses (primes), and deductions (cuts). Payroll generation uses these amounts."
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
                <div
                  key={emp.id}
                  className="rounded-lg border border-border p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">{emp.fullName}</p>
                      <p className="text-xs text-muted-foreground">{emp.position || emp.email || "—"}</p>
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
                      <Label htmlFor={`bonus-${emp.id}`}>Bonus (primes)</Label>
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
                      <Label htmlFor={`cuts-${emp.id}`}>Deductions (cuts)</Label>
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
                        onChange={(ev) => updateDraft(emp.id, { currency: ev.target.value.toUpperCase() })}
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
                      placeholder="Bank details, tax info, one-off adjustments…"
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

      <Panel title="Generate payroll">
        <p className="text-sm text-muted-foreground mb-3">
          Creates or updates the current month payslip using each employee&apos;s saved salary, primes,
          and deductions.
        </p>
        <Button onClick={generate} disabled={busy || activeEmployees.length === 0}>
          {busy ? "Generating…" : "Generate current month"}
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
                  {p.status === "generated" ? (
                    <Button size="sm" variant="outline" onClick={() => markPaid(p.id)}>
                      Mark paid
                    </Button>
                  ) : null}
                </div>
                {p.lines?.length ? (
                  <ul className="mt-3 space-y-2 text-sm">
                    {p.lines.map((line, i) => (
                      <li key={line.id ?? i} className="rounded-md bg-muted/40 p-2">
                        <div className="flex justify-between font-medium">
                          <span>{line.employeeName}</span>
                          <span className="tabular-nums">
                            {formatMoney(line.netPay ?? 0, "USD")}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Salary {formatMoney(line.baseSalary ?? 0, "USD")}
                          {" · "}
                          Primes +{formatMoney(line.bonus ?? 0, "USD")}
                          {" · "}
                          Cuts −{formatMoney(line.deductions ?? 0, "USD")}
                        </p>
                      </li>
                    ))}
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
