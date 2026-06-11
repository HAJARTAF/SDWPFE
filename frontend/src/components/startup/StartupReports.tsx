import { useCallback, useEffect, useState } from "react";
import { api, ApiClientError, type StartupProject, type StartupProjectReport } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";
import { downloadProjectReportPdf } from "@/modules/startup/projectReportPdf";
import { notify } from "@/lib/feedback";

export function StartupReports({
  workspaceId,
  canGenerate,
}: {
  workspaceId: string;
  canGenerate?: boolean;
}) {
  const { activeProjectId, projects } = useStartupProject();
  const [projectId, setProjectId] = useState(activeProjectId ?? "");
  const [report, setReport] = useState<StartupProjectReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (activeProjectId && !projectId) setProjectId(activeProjectId);
  }, [activeProjectId, projectId]);

  const loadProjects = useCallback(async () => {
    if (projects.length) return;
    try {
      await api.startup.listProjects(workspaceId);
    } catch {
      /* context may already have projects */
    }
  }, [workspaceId, projects.length]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  async function generate() {
    if (!projectId) {
      notify.error("Select a project first");
      return;
    }
    setGenerating(true);
    setLoading(true);
    try {
      const res = await api.startup.generateProjectReport(workspaceId, projectId);
      setReport(res.report);
      notify.success("Project report generated");
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not generate report");
    } finally {
      setGenerating(false);
      setLoading(false);
    }
  }

  if (loading && !report) return <StartupLoading />;

  const projectList: StartupProject[] = projects;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Delivery"
        title="Project reports"
        description="Generate per-project reports with team, tasks, sprints, roadmap, KPIs, and bugs."
      />

      <Panel title="Select project">
        <div className="flex flex-wrap gap-2 items-end">
          <select
            className="h-9 rounded-md border px-2 text-sm min-w-[200px]"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">Choose project…</option>
            {projectList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          {canGenerate ? (
            <Button onClick={() => void generate()} disabled={generating || !projectId}>
              {generating ? "Generating…" : "Generate report"}
            </Button>
          ) : null}
        </div>
      </Panel>

      {!report ? (
        <StartupEmpty message="Select a project and generate a report." />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => downloadProjectReportPdf(report)}>
              Export PDF
            </Button>
          </div>
          <Panel title={report.project.title}>
            <p className="text-sm text-muted-foreground">
              {report.team?.name ? `Team: ${report.team.name} · ` : ""}
              Tasks {report.tasks.done}/{report.tasks.total} · Sprints {report.sprints.completed}/
              {report.sprints.total} · Roadmap {report.roadmap.avgProgress}%
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-muted-foreground">KPIs</p>
                <ul className="text-sm mt-1 space-y-1">
                  {report.kpis.map((k) => (
                    <li key={k.id}>
                      {k.metricName}: {k.metricValue}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">Bugs</p>
                <p className="text-sm mt-1">
                  {report.bugs.open} open / {report.bugs.total} total
                </p>
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
