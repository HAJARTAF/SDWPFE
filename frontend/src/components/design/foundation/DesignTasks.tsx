import { useState } from "react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  useDesignProjects,
  useDesignTasks,
  useDesignFoundationMutations,
} from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignTasks({
  workspaceId,
  projectId: fixedProjectId,
}: {
  workspaceId?: string;
  projectId?: string;
}) {
  const projects = useDesignProjects(workspaceId);
  const [projectId, setProjectId] = useState(fixedProjectId ?? "");
  const activeProjectId = fixedProjectId ?? projectId;
  const { data, isLoading, isError, error } = useDesignTasks(workspaceId, activeProjectId || undefined);
  const mutations = useDesignFoundationMutations(workspaceId ?? "");
  const [title, setTitle] = useState("");

  if (!workspaceId) return <DesignEmpty title="No workspace selected" />;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !activeProjectId) return;
    await mutations.createTask.mutateAsync({
      projectId: activeProjectId,
      title: title.trim(),
      status: "todo",
    });
    setTitle("");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tasks</h1>
        {!fixedProjectId && projects.data?.projects?.length ? (
          <select
            className="mt-2 rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">All projects</option>
            {projects.data.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title ?? p.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {activeProjectId ? (
        <form onSubmit={handleCreate} className="flex gap-2">
          <Input placeholder="Task title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit" disabled={mutations.createTask.isPending}>
            Add task
          </Button>
        </form>
      ) : null}

      {isLoading ? (
        <DesignLoading />
      ) : isError ? (
        <DesignError message={error?.message ?? "Failed to load tasks"} />
      ) : (data?.tasks?.length ?? 0) === 0 ? (
        <DesignEmpty title="No tasks" description={activeProjectId ? "Add a task above." : "Filter by project or create a project first."} />
      ) : (
        <div className="grid gap-2">
          {data!.tasks.map((t) => (
            <Panel key={t.id}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{t.title}</p>
                  <p className="text-xs text-muted-foreground">{t.description || "—"}</p>
                </div>
                <div className="flex gap-2">
                  <Badge variant="secondary">{t.status}</Badge>
                  {t.approvalStatus && t.approvalStatus !== "none" ? (
                    <Badge variant="outline">{t.approvalStatus}</Badge>
                  ) : null}
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
