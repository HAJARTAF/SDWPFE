import { useCallback, useEffect, useState } from "react";
import { api, type StartupKpi } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  StartupPageHeader,
  StartupEmpty,
  StartupLoading,
  StartupStatCard,
} from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";
import { StartupProjectMeta } from "./StartupProjectBar";

export function StartupKpis({
  workspaceId,
  readOnly,
}: {
  workspaceId: string;
  readOnly?: boolean;
}) {
  const { activeProjectId, projects } = useStartupProject();
  const [kpis, setKpis] = useState<StartupKpi[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [linkProjectId, setLinkProjectId] = useState("");

  const kpiProjectId = activeProjectId || linkProjectId || undefined;

  useEffect(() => {
    if (activeProjectId) setLinkProjectId(activeProjectId);
    else if (projects[0]?.id) setLinkProjectId((prev) => prev || projects[0].id);
  }, [activeProjectId, projects]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.startup.listKpis(workspaceId, activeProjectId);
      setKpis(res.kpis);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, activeProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const v = Number(value);
    if (!name.trim() || Number.isNaN(v)) return;
    await api.startup.createKpi(workspaceId, {
      metricName: name.trim(),
      metricValue: v,
      metricType: "custom",
      projectId: kpiProjectId,
    });
    setName("");
    setValue("");
    load();
  }

  if (loading) return <StartupLoading />;

  const latest = kpis.slice(0, 6);

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Growth"
        title="KPI dashboard"
        description="MRR, retention, velocity, and custom metrics."
      />
      {!readOnly ? (
        <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-2">
          {!activeProjectId && projects.length > 0 ? (
            <div className="space-y-1">
              <Label htmlFor="kpi-project" className="text-xs text-muted-foreground">
                Project
              </Label>
              <select
                id="kpi-project"
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={linkProjectId}
                onChange={(e) => setLinkProjectId(e.target.value)}
              >
                <option value="">Workspace-wide</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Metric name"
            className="max-w-[180px]"
          />
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Value"
            type="number"
            className="max-w-[120px]"
          />
          <Button type="submit">Record</Button>
        </form>
      ) : null}
      {latest.length === 0 ? (
        <StartupEmpty message="No KPIs recorded yet." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {latest.map((k) => (
            <StartupStatCard
              key={k.id}
              label={`${k.metricName} (${k.metricType ?? "custom"})`}
              value={k.metricValue}
            />
          ))}
        </div>
      )}
      {kpis.length > 6 ? (
        <Panel title="All metrics">
          <ul className="text-sm space-y-1">
            {kpis.map((k) => (
              <li key={k.id}>
                {k.metricName}: {k.metricValue}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
