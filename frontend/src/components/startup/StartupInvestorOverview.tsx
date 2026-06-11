import type { StartupHub } from "@/lib/api";
import { StartupPageHeader, StartupStatCard } from "@/modules/startup/startupShared";
import { Panel } from "@/components/dashboard/widgets";

export function StartupInvestorOverview({ hub }: { hub: StartupHub }) {
  const completion =
    hub.projects.length > 0
      ? Math.round(
          hub.projects.reduce((s, p) => s + (p.completionPercentage ?? 0), 0) / hub.projects.length,
        )
      : 0;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Investor view"
        title="Startup progress"
        description="High-level visibility into roadmap, KPIs, and releases."
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <StartupStatCard label="Active products" value={hub.stats.projectCount} />
        <StartupStatCard label="Avg completion" value={`${completion}%`} />
        <StartupStatCard
          label="Successful releases"
          value={hub.recentDeployments.filter((d) => d.deploymentStatus === "success").length}
        />
      </div>
      <Panel title="Upcoming milestones">
        {hub.roadmap.length === 0 ? (
          <p className="text-sm text-muted-foreground">No milestones published.</p>
        ) : (
          <ul className="text-sm space-y-2">
            {hub.roadmap.slice(0, 6).map((r) => (
              <li key={r.id}>
                {r.milestone} — {r.progress ?? 0}%
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
