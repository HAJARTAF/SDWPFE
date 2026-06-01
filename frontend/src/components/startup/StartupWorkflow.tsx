import { useCallback, useEffect, useState } from "react";
import { api, type StartupDailyLog } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";

export function StartupWorkflow({
  workspaceId,
  mode,
}: {
  workspaceId: string;
  mode: "pm" | "developer";
}) {
  const [logs, setLogs] = useState<StartupDailyLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [completedWork, setCompletedWork] = useState("");
  const [blockers, setBlockers] = useState("");
  const [nextTasks, setNextTasks] = useState("");
  const [workedHours, setWorkedHours] = useState("8");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.startup.listDailyLogs(
        workspaceId,
        mode === "developer" ? { mine: "true" } : undefined,
      );
      setLogs(res.dailyLogs);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, mode]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveLog(e: React.FormEvent) {
    e.preventDefault();
    await api.startup.upsertDailyLog(workspaceId, {
      completedWork,
      blockers,
      nextTasks,
      workedHours: Number(workedHours) || 0,
    });
    setCompletedWork("");
    setBlockers("");
    setNextTasks("");
    load();
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Workflow"
        title={mode === "developer" ? "Daily update" : "Team workflow"}
        description="Daily logs visible to founders and product managers."
      />
      {mode === "developer" ? (
        <form onSubmit={saveLog} className="space-y-3 max-w-lg">
          <Textarea
            value={completedWork}
            onChange={(e) => setCompletedWork(e.target.value)}
            placeholder="What you completed today"
            rows={3}
          />
          <Textarea
            value={blockers}
            onChange={(e) => setBlockers(e.target.value)}
            placeholder="Blockers"
            rows={2}
          />
          <Textarea
            value={nextTasks}
            onChange={(e) => setNextTasks(e.target.value)}
            placeholder="Next tasks"
            rows={2}
          />
          <input
            type="number"
            className="h-9 w-24 rounded-md border border-input px-2 text-sm"
            value={workedHours}
            onChange={(e) => setWorkedHours(e.target.value)}
            min={0}
            max={24}
            step={0.5}
          />
          <Button type="submit">Save today&apos;s log</Button>
        </form>
      ) : null}
      {logs.length === 0 ? (
        <StartupEmpty message="No daily logs yet." />
      ) : (
        <ul className="space-y-2">
          {logs.map((log) => (
            <Panel key={log.id}>
              <p className="text-xs text-muted-foreground">
                {new Date(log.logDate).toLocaleDateString()} · {log.workedHours}h
              </p>
              <p className="text-sm mt-2">{log.completedWork}</p>
              {log.blockers ? (
                <p className="text-sm text-destructive mt-1">Blockers: {log.blockers}</p>
              ) : null}
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
