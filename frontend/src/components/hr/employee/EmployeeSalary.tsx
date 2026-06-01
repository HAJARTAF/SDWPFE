import { useCallback, useEffect, useState } from "react";
import { api, type HrPayroll } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";

function formatMoney(amount: number, currency = "USD") {
  try {
    return amount.toLocaleString(undefined, { style: "currency", currency });
  } catch {
    return amount.toLocaleString(undefined, { style: "currency", currency: "USD" });
  }
}

export function EmployeeSalary({ workspaceId }: { workspaceId: string }) {
  const [payroll, setPayroll] = useState<HrPayroll[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { payroll: rows } = await api.hr.listPayroll(workspaceId);
      setPayroll(rows);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader title="My salary" description="Payslips and payment history assigned by HR." />
      <Panel title="Payslips">
        {payroll.length === 0 ? (
          <HrEmpty message="No payslips available yet." />
        ) : (
          <ul className="space-y-3">
            {payroll.map((p) =>
              (p.lines ?? []).map((line, i) => (
                <li key={`${p.id}-${i}`} className="rounded-lg border border-border p-3 text-sm">
                  <p className="font-medium">{p.period}</p>
                  <p className="text-muted-foreground">Status: {line.status ?? p.status}</p>
                  <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
                    <div className="flex justify-between">
                      <dt>Base salary</dt>
                      <dd className="tabular-nums text-foreground">
                        {formatMoney(line.baseSalary ?? 0)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Bonus (primes)</dt>
                      <dd className="tabular-nums text-foreground">
                        +{formatMoney(line.bonus ?? 0)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Deductions (cuts)</dt>
                      <dd className="tabular-nums text-foreground">
                        −{formatMoney(line.deductions ?? 0)}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 font-medium tabular-nums">
                    Net pay: {formatMoney(line.netPay ?? 0)}
                  </p>
                </li>
              )),
            )}
          </ul>
        )}
      </Panel>
    </div>
  );
}
