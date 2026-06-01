import { useCallback, useEffect, useState } from "react";
import { api, type StartupRoadmapItem } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";
import { StartupProjectMeta } from "./StartupProjectBar";

export function StartupRoadmap({
  workspaceId,
  readOnly,
}: {
  workspaceId: string;
  readOnly?: boolean;
}) {
  const { activeProjectId, projects } = useStartupProject();
  const [roadmap, setRoadmap] = useState<StartupRoadmapItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [milestone, setMilestone] = useState("");
  const [projectId, setProjectId] = useState("");

  const effectiveProjectId = activeProjectId || projectId;

  useEffect(() => {
    if (activeProjectId) setProjectId(activeProjectId);
    else if (projects[0]?.id) setProjectId((prev) => prev || projects[0].id);
  }, [activeProjectId, projects]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.startup.listRoadmap(workspaceId, activeProjectId);
      setRoadmap(r.roadmap);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, activeProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!milestone.trim() || !effectiveProjectId) return;
    await api.startup.createRoadmapItem(workspaceId, {
      milestone: milestone.trim(),
      projectId: effectiveProjectId,
    });
    setMilestone("");
    load();
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Roadmap"
        title="Product roadmap"
        description="Milestones, releases, and delivery phases."
      />
      {!readOnly && projects.length > 0 ? (
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-2">
          {!activeProjectId ? (
            <div className="space-y-1">
              <Label htmlFor="roadmap-project" className="text-xs text-muted-foreground">
                Project
              </Label>
              <select
                id="roadmap-project"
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
            value={milestone}
            onChange={(e) => setMilestone(e.target.value)}
            placeholder="Milestone name"
            className="max-w-xs"
          />
          <Button type="submit">Add milestone</Button>
        </form>
      ) : null}
      {roadmap.length === 0 ? (
        <StartupEmpty message="No roadmap milestones yet." />
      ) : (
        <ul className="space-y-3">
          {roadmap.map((item) => (
            <Panel key={item.id}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold">{item.milestone}</h3>
                  <StartupProjectMeta projectId={item.projectId} className="mt-1" />
                  <p className="text-xs text-muted-foreground mt-1">
                    {item.status} · {item.progress ?? 0}%
                    {item.approvedByFounder ? " · Approved" : ""}
                  </p>
                </div>
              </div>
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
