import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type StartupSprint, type StartupTask } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";
import { StartupProjectMeta } from "./StartupProjectBar";
import { cn } from "@/lib/utils";

const COLUMNS = ["backlog", "todo", "in_progress", "testing", "done"] as const;

export function StartupSprintBoard({ workspaceId }: { workspaceId: string }) {
  const { activeProjectId, projectName } = useStartupProject();
  const [sprints, setSprints] = useState<StartupSprint[]>([]);
  const [tasks, setTasks] = useState<StartupTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [sprintName, setSprintName] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const taskParams = activeProjectId ? { projectId: activeProjectId } : undefined;
      const [s, t] = await Promise.all([
        api.startup.listSprints(workspaceId, activeProjectId),
        api.startup.listTasks(workspaceId, taskParams),
      ]);
      setSprints(s.sprints);
      setTasks(t.tasks);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, activeProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  const active = useMemo(
    () => sprints.find((s) => s.sprintStatus === "active") ?? sprints[0],
    [sprints],
  );

  const sprintTasks = useMemo(() => {
    if (!active?.id) return tasks;
    return tasks.filter((t) => !t.sprintId || t.sprintId === active.id);
  }, [tasks, active]);

  async function moveTask(taskId: string, status: string) {
    await api.startup.updateTask(workspaceId, taskId, { status });
    load();
  }

  async function handleCreateSprint(e: React.FormEvent) {
    e.preventDefault();
    if (!sprintName.trim() || !activeProjectId) return;
    setCreating(true);
    try {
      await api.startup.createSprint(workspaceId, {
        projectId: activeProjectId,
        sprintName: sprintName.trim(),
        sprintStatus: "active",
      });
      setSprintName("");
      await load();
    } finally {
      setCreating(false);
    }
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Sprints"
        title="Sprint board"
        description={
          active
            ? `${active.sprintName} · velocity ${active.velocity ?? 0}${
                activeProjectId ? ` · ${projectName(activeProjectId)}` : ""
              }`
            : activeProjectId
              ? `Kanban for ${projectName(activeProjectId)}.`
              : "Select a project above to focus the board."
        }
      />
      {activeProjectId ? (
        <form onSubmit={handleCreateSprint} className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="sprint-name" className="text-xs text-muted-foreground">
              New sprint
            </Label>
            <Input
              id="sprint-name"
              value={sprintName}
              onChange={(e) => setSprintName(e.target.value)}
              placeholder="Sprint name"
              className="max-w-xs"
            />
          </div>
          <Button type="submit" disabled={creating || !sprintName.trim()}>
            {creating ? "Creating…" : "Start sprint"}
          </Button>
        </form>
      ) : null}
      {sprintTasks.length === 0 ? (
        <StartupEmpty
          message={
            activeProjectId
              ? "No tasks for this project. Assign tasks from the Tasks view."
              : "Select a project to load the sprint board."
          }
        />
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {COLUMNS.map((col) => (
            <div key={col} className="min-w-[200px] flex-1">
              <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
                {col.replace("_", " ")}
              </p>
              <div className="space-y-2">
                {sprintTasks
                  .filter((t) => t.status === col)
                  .map((t) => (
                    <div
                      key={t.id}
                      className={cn(
                        "rounded-md border border-border bg-card p-3 text-sm shadow-sm",
                      )}
                    >
                      <p className="font-medium">{t.title}</p>
                      <StartupProjectMeta projectId={t.projectId} className="mt-1" />
                      <select
                        className="mt-2 w-full text-xs rounded border border-input bg-background px-1 py-1"
                        value={t.status}
                        onChange={(e) => moveTask(t.id, e.target.value)}
                      >
                        {COLUMNS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {active?.burndownData?.length ? (
        <Panel title="Burndown (latest)">
          <ul className="text-xs text-muted-foreground space-y-1">
            {active.burndownData.slice(-7).map((b, i) => (
              <li key={i}>
                {new Date(b.date).toLocaleDateString()} — remaining {b.remainingPoints}, done{" "}
                {b.completedPoints}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
