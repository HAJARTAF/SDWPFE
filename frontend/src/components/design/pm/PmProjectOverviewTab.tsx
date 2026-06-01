import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/dashboard/widgets";
import type { DesignPmProjectReview } from "@/lib/api";

export function PmProjectOverviewTab({ review }: { review: DesignPmProjectReview }) {
  const openTasks = review.tasks.filter((t) => t.status !== "done");
  const pendingApprovals = review.approvals.filter(
    (a) => a.status === "pending" || a.status === "submitted",
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{review.project.progress ?? 0}%</p>
          <p className="text-xs text-muted-foreground">Progress</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-sm font-medium">
            {review.project.dueDate
              ? format(new Date(review.project.dueDate), "MMM d, yyyy")
              : "—"}
          </p>
          <p className="text-xs text-muted-foreground">Deadline</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{openTasks.length}</p>
          <p className="text-xs text-muted-foreground">Open tasks</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{pendingApprovals.length}</p>
          <p className="text-xs text-muted-foreground">Pending validations</p>
        </div>
      </div>

      {review.project.objectives ? (
        <Panel title="Objectives">
          <p className="text-sm whitespace-pre-wrap">{review.project.objectives}</p>
        </Panel>
      ) : null}

      <Panel title="Team">
        <ul className="space-y-2 text-sm">
          <li>
            <span className="text-muted-foreground">PM · </span>
            {review.team.projectManagerName ?? "—"}
          </li>
          <li>
            <span className="text-muted-foreground">Marketing · </span>
            {review.team.marketingManagerName ?? "—"}
          </li>
          <li>
            <span className="text-muted-foreground">Designers · </span>
            {review.team.designerNames?.length
              ? review.team.designerNames.join(", ")
              : "—"}
          </li>
        </ul>
      </Panel>

      {(review.project.milestones?.length ?? 0) > 0 ? (
        <Panel title="Milestones">
          <ul className="space-y-2">
            {review.project.milestones!.map((m, i) => (
              <li
                key={i}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
              >
                <span className={m.completed ? "line-through text-muted-foreground" : ""}>
                  {m.title}
                </span>
                <div className="flex items-center gap-2">
                  {m.dueDate ? (
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(m.dueDate), "MMM d")}
                    </span>
                  ) : null}
                  {m.completed ? <Badge variant="secondary">Done</Badge> : null}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel title="Recent activity">
        {review.activities.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <ul className="max-h-48 space-y-2 overflow-y-auto text-sm">
            {review.activities.slice(0, 8).map((a) => (
              <li key={a.id} className="border-b border-border/40 pb-2 last:border-0">
                <p className="font-medium">{a.title}</p>
                <p className="text-xs text-muted-foreground">
                  {a.actorName}
                  {a.createdAt ? ` · ${format(new Date(a.createdAt), "MMM d, h:mm a")}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Open tasks" subtitle="Needs attention">
        {openTasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">All tasks completed.</p>
        ) : (
          <ul className="space-y-2">
            {openTasks.slice(0, 6).map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
              >
                <span>{t.title}</span>
                <Badge variant="outline" className="capitalize">
                  {t.status}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
