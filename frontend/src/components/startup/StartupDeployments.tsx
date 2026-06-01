import { useCallback, useEffect, useState } from "react";
import { api, type StartupDeployment } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";
import { StartupProjectMeta } from "./StartupProjectBar";

export function StartupDeployments({
  workspaceId,
  canCreate,
}: {
  workspaceId: string;
  canCreate?: boolean;
}) {
  const { activeProjectId, projects } = useStartupProject();
  const [deployments, setDeployments] = useState<StartupDeployment[]>([]);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState("");
  const [projectId, setProjectId] = useState("");

  const effectiveProjectId = activeProjectId || projectId;

  useEffect(() => {
    if (activeProjectId) setProjectId(activeProjectId);
    else if (projects[0]?.id) setProjectId((prev) => prev || projects[0].id);
  }, [activeProjectId, projects]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await api.startup.listDeployments(workspaceId, activeProjectId);
      setDeployments(d.deployments);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, activeProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!version.trim() || !effectiveProjectId) return;
    await api.startup.createDeployment(workspaceId, {
      projectId: effectiveProjectId,
      deploymentVersion: version.trim(),
      environment: "staging",
      deploymentStatus: "success",
    });
    setVersion("");
    load();
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Delivery"
        title="Deployment center"
        description="Release history, environments, and rollback flags."
      />
      {canCreate && projects.length > 0 ? (
        <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-2">
          {!activeProjectId ? (
            <div className="space-y-1">
              <Label htmlFor="deploy-project" className="text-xs text-muted-foreground">
                Project
              </Label>
              <select
                id="deploy-project"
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
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="Version e.g. v1.2.0"
            className="max-w-xs"
          />
          <Button type="submit">Log deployment</Button>
        </form>
      ) : null}
      {deployments.length === 0 ? (
        <StartupEmpty message="No deployments logged yet." />
      ) : (
        <ul className="space-y-2">
          {deployments.map((d) => (
            <Panel key={d.id}>
              <div className="flex justify-between">
                <span className="font-medium">{d.deploymentVersion}</span>
                <span className="text-xs text-muted-foreground">{d.deploymentStatus}</span>
              </div>
              <StartupProjectMeta projectId={d.projectId} className="mt-1" />
              <p className="text-xs text-muted-foreground mt-1">
                {d.environment}
                {d.rollbackAvailable ? " · rollback available" : ""}
              </p>
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
