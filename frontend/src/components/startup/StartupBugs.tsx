import { useCallback, useEffect, useState } from "react";
import { api, type StartupBug } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";
import { StartupProjectMeta } from "./StartupProjectBar";

export function StartupBugs({ workspaceId }: { workspaceId: string }) {
  const { activeProjectId, projects } = useStartupProject();
  const [bugs, setBugs] = useState<StartupBug[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState("");

  const effectiveProjectId = activeProjectId || projectId;

  useEffect(() => {
    if (activeProjectId) setProjectId(activeProjectId);
    else if (projects[0]?.id) setProjectId((prev) => prev || projects[0].id);
  }, [activeProjectId, projects]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const b = await api.startup.listBugs(workspaceId, activeProjectId);
      setBugs(b.bugs);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, activeProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !effectiveProjectId) return;
    await api.startup.createBug(workspaceId, {
      title: title.trim(),
      projectId: effectiveProjectId,
      severity: "medium",
    });
    setTitle("");
    load();
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Quality"
        title="Bug tracker"
        description="Report, triage, and fix issues across environments."
      />
      {projects.length > 0 ? (
        <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-2">
          {!activeProjectId ? (
            <div className="space-y-1">
              <Label htmlFor="bug-project" className="text-xs text-muted-foreground">
                Project
              </Label>
              <select
                id="bug-project"
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Bug title"
            className="max-w-sm"
          />
          <Button type="submit">Report bug</Button>
        </form>
      ) : null}
      {bugs.length === 0 ? (
        <StartupEmpty message="No bugs reported." />
      ) : (
        <ul className="space-y-2">
          {bugs.map((b) => (
            <Panel key={b.id}>
              <div className="flex justify-between">
                <span className="font-medium">{b.title}</span>
                <span className="text-xs uppercase text-muted-foreground">{b.severity}</span>
              </div>
              <StartupProjectMeta projectId={b.projectId} className="mt-1" />
              <p className="text-xs text-muted-foreground mt-1">
                {b.status} · {b.environment}
              </p>
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
