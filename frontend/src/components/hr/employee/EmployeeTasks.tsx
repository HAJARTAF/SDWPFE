import { useCallback, useEffect, useState } from "react";
import { api, type HrTask } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";

export function EmployeeTasks({ workspaceId }: { workspaceId: string }) {
  const [tasks, setTasks] = useState<HrTask[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { tasks: rows } = await api.hr.listTasks(workspaceId);
      setTasks(rows);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function complete(id: string) {
    await api.hr.updateTask(workspaceId, id, { status: "done" });
    await load();
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader title="My tasks" description="Administrative tasks assigned by HR." />
      <Panel title="Tasks">
        {tasks.length === 0 ? (
          <HrEmpty message="No tasks assigned." />
        ) : (
          <ul className="space-y-2">
            {tasks.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between rounded-lg border border-border p-3 text-sm"
              >
                <div>
                  <p className="font-medium">{t.title}</p>
                  <p className="text-xs text-muted-foreground">{t.status}</p>
                </div>
                {t.status !== "done" ? (
                  <Button size="sm" onClick={() => complete(t.id)}>
                    Mark done
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
