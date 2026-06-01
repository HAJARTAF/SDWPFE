import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { Bell, CheckCircle2, Download, FolderKanban, MessageSquare } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import type { DesignClientHub } from "@/lib/api";

export function ClHome({
  hub,
  workspaceId,
  sector,
}: {
  hub: DesignClientHub;
  workspaceId?: string;
  sector: string;
}) {
  const search = (view: string) => ({ view, ws: workspaceId });

  const cards = [
    { label: "Projects", value: hub.stats.projectCount, icon: FolderKanban, view: "overview" },
    {
      label: "Awaiting your review",
      value: hub.stats.pendingReview,
      icon: Bell,
      view: "feedback-requests",
      accent: hub.stats.pendingReview > 0,
    },
    {
      label: "Approved",
      value: hub.stats.approvedCount,
      icon: CheckCircle2,
      view: "feedback-requests",
    },
    {
      label: "Downloads",
      value: hub.stats.deliverableCount,
      icon: Download,
      view: "downloads",
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{ background: "linear-gradient(135deg, var(--sector-glow), transparent 55%)" }}
        />
        <div className="relative">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Client portal
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Your projects</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Track progress, review deliverables, approve work, and message your project manager —
            without internal agency data.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.label}
              to="/dashboard/$sector"
              params={{ sector }}
              search={search(c.view)}
              className={`rounded-xl border bg-card p-5 transition-shadow hover:shadow-md ${
                c.accent ? "border-amber-500/50" : "border-border"
              }`}
            >
              <Icon className="h-5 w-5 text-[var(--sector-primary)]" />
              <p className="mt-3 text-2xl font-semibold">{c.value}</p>
              <p className="text-sm font-medium">{c.label}</p>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Project progress" subtitle="Live status from your agency">
          {hub.projects.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No projects linked to your account yet. Your PM will grant access when a project
              starts.
            </p>
          ) : (
            <ul className="space-y-3">
              {hub.projects.map((p) => (
                <li key={p.id} className="rounded-lg border border-border/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{p.name}</span>
                    <Badge variant="secondary">{p.status}</Badge>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-muted">
                    <div
                      className="h-2 rounded-full bg-[var(--sector-primary)]"
                      style={{ width: `${p.progress ?? p.completionPercentage ?? 0}%` }}
                    />
                  </div>
                  {p.dueDate && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Due {format(new Date(p.dueDate), "MMM d, yyyy")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Upcoming" subtitle="Deadlines & milestones">
          {hub.calendarItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">No upcoming dates.</p>
          ) : (
            <ul className="space-y-2">
              {hub.calendarItems.slice(0, 6).map((e) => (
                <li
                  key={e.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                >
                  <span>{e.title}</span>
                  <span className="text-muted-foreground">
                    {format(new Date(e.startAt), "MMM d")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={search("calendar")}
            className="mt-3 inline-block text-sm text-[var(--sector-primary)]"
          >
            Open calendar →
          </Link>
        </Panel>
      </div>

      {hub.projectManagers.length > 0 && (
        <Panel title="Your project manager" subtitle="Direct contact">
          <ul className="space-y-2">
            {hub.projectManagers.map((pm) => (
              <li key={pm.userId} className="flex items-center justify-between text-sm">
                <span>
                  {pm.name} · {pm.email}
                </span>
                <Link
                  to="/dashboard/$sector"
                  params={{ sector }}
                  search={search("messages")}
                  className="inline-flex items-center gap-1 text-[var(--sector-primary)]"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Message
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
