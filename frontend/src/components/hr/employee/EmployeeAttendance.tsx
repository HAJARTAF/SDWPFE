import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiClientError, type HrAttendance } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import { toast } from "sonner";

function isSameCalendarDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function findTodayRecord(rows: HrAttendance[]) {
  const now = new Date();
  return rows.find((r) => isSameCalendarDay(new Date(r.date), now));
}

export function EmployeeAttendance({ workspaceId }: { workspaceId: string }) {
  const [rows, setRows] = useState<HrAttendance[]>([]);
  const [todayRecord, setTodayRecord] = useState<HrAttendance | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { attendance } = await api.hr.listAttendance(workspaceId);
      setRows(attendance);
      setTodayRecord(findTodayRecord(attendance) ?? null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to load attendance";
      setError(msg);
      setRows([]);
      setTodayRecord(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const canClockIn = useMemo(
    () => !todayRecord?.clockIn,
    [todayRecord],
  );
  const canClockOut = useMemo(
    () => !!todayRecord?.clockIn && !todayRecord?.clockOut,
    [todayRecord],
  );

  async function clock(action: "in" | "out") {
    setBusy(true);
    setError(null);
    try {
      const result =
        action === "in"
          ? await api.hr.clockIn(workspaceId)
          : await api.hr.clockOut(workspaceId);
      const record = result.attendance;
      setTodayRecord(record);
      setRows((prev) => {
        const without = prev.filter((r) => r.id !== record.id);
        return [record, ...without].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        );
      });
      toast.success(action === "in" ? "Clocked in" : "Clocked out");
      await load();
    } catch (e) {
      const msg =
        e instanceof ApiClientError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Attendance action failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader title="My attendance" description="Clock in and out; view your history." />

      {todayRecord ? (
        <p className="text-sm text-muted-foreground">
          Today: <span className="font-medium text-foreground">{todayRecord.status}</span>
          {todayRecord.clockIn ? (
            <>
              {" "}
              · In {new Date(todayRecord.clockIn).toLocaleTimeString()}
              {todayRecord.clockOut
                ? ` · Out ${new Date(todayRecord.clockOut).toLocaleTimeString()}`
                : null}
            </>
          ) : null}
        </p>
      ) : null}

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => clock("in")} disabled={busy || !canClockIn}>
          {busy && canClockIn ? "Clocking in…" : "Clock in"}
        </Button>
        <Button
          variant="outline"
          onClick={() => clock("out")}
          disabled={busy || !canClockOut}
        >
          {busy && canClockOut ? "Clocking out…" : "Clock out"}
        </Button>
      </div>

      <Panel title="History">
        {rows.length === 0 ? (
          <HrEmpty message="No attendance records yet. Tap Clock in to start your day." />
        ) : (
          <ul className="space-y-2 text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2">
                <span>{new Date(r.date).toLocaleDateString()}</span>
                <span className="text-muted-foreground">
                  {r.status}
                  {r.clockIn ? ` · ${new Date(r.clockIn).toLocaleTimeString()}` : ""}
                  {r.clockOut ? ` – ${new Date(r.clockOut).toLocaleTimeString()}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
