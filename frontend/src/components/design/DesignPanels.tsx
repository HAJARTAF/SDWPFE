import { useMemo, useState } from "react";
import { format, isSameDay } from "date-fns";
import { Link } from "@tanstack/react-router";
import { Plus, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/dashboard/widgets";
import { useDesignAgency } from "@/modules/design/useDesignAgency";
import { DESIGN_PREVIEW_ROLES } from "@/modules/design/designRoles";
import type { WorkspaceRole } from "@/lib/api";
import { Calendar } from "@/components/ui/calendar";
import { SectorPlaceholder } from "@/components/dashboard/SectorPlaceholder";

type Props = { workspaceId?: string; sector: string; role: WorkspaceRole | "tenant-admin" };

export function DesignProjectsPanel({ workspaceId, sector, role }: Props) {
  const { hub, isOffline, refresh } = useDesignAgency(workspaceId, role);
  async function createProject() {
    if (!workspaceId || isOffline) return;
    const name = window.prompt("Project name");
    if (!name?.trim()) return;
    await api.designAgency.createProject(workspaceId, { name: name.trim() });
    void refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <h1 className="text-2xl font-semibold">Projects</h1>
        {!isOffline &&
        (role === "owner" || role === "admin" || role === "manager" || role === "tenant-admin") ? (
          <Button
            size="sm"
            onClick={() => void createProject()}
            style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
          >
            <Plus className="mr-2 h-4 w-4" /> New project
          </Button>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {hub.projects.map((p) => (
          <Link
            key={p.id}
            to="/dashboard/$sector"
            params={{ sector: sector ?? "design" }}
            search={{ view: "board", ws: workspaceId, projectId: p.id }}
            className="rounded-xl border border-border bg-card p-5 transition-all hover:shadow-lg hover:border-[var(--sector-primary)]/40"
          >
            <h3 className="font-semibold">{p.name}</h3>
            <p className="text-sm text-muted-foreground">{p.clientName || "Internal"}</p>
            <Badge className="mt-2" variant="secondary">
              {p.progress ?? 0}%
            </Badge>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function DesignCalendarPanel({ workspaceId, role }: Omit<Props, "sector">) {
  const { hub } = useDesignAgency(workspaceId, role);
  const [selected, setSelected] = useState<Date>(new Date());
  const dayEvents = useMemo(
    () => hub.events.filter((e) => isSameDay(new Date(e.startAt), selected)),
    [hub.events, selected],
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Calendar</h1>
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Panel className="p-2">
          <Calendar mode="single" selected={selected} onSelect={(d) => d && setSelected(d)} />
        </Panel>
        <Panel title={format(selected, "MMMM d, yyyy")}>
          {dayEvents.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No events scheduled</p>
          ) : (
            <ul className="space-y-2">
              {dayEvents.map((e) => (
                <li key={e.id} className="rounded-lg border px-3 py-2 text-sm font-medium">
                  {e.title}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

export function DesignAssetsPanel({ workspaceId, role }: Omit<Props, "sector">) {
  const { hub, isOffline, refresh } = useDesignAgency(workspaceId, role);
  return (
    <div className="space-y-6">
      <div className="flex justify-between">
        <h1 className="text-2xl font-semibold">Assets library</h1>
        {!isOffline && (
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const name = window.prompt("Asset name");
              if (!name || !workspaceId) return;
              await api.designAgency.createAsset(workspaceId, { name });
              void refresh();
            }}
          >
            <Upload className="mr-2 h-4 w-4" /> Upload
          </Button>
        )}
      </div>
      <Panel title={`${hub.assets.length} files`}>
        <ul className="space-y-2">
          {hub.assets.map((a) => (
            <li key={a.id} className="flex justify-between rounded-lg border px-3 py-2 text-sm">
              <span>{a.name}</span>
              <Badge variant="outline">v{a.version ?? 1}</Badge>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

export function DesignCampaignsPanel({ workspaceId, role }: Omit<Props, "sector">) {
  const { hub } = useDesignAgency(workspaceId, role);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Campaigns</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {hub.campaigns.map((c) => (
          <Panel key={c.id} title={c.name}>
            <p className="text-sm text-muted-foreground">
              Budget ${c.budget} · Spent ${c.spent}
            </p>
            <p className="mt-2 text-lg font-semibold">
              ROI {c.roi}x · {c.kpi}
            </p>
          </Panel>
        ))}
      </div>
    </div>
  );
}

export function DesignPostsPanel({ workspaceId, role }: Omit<Props, "sector">) {
  const { hub } = useDesignAgency(workspaceId, role);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Scheduled posts</h1>
      <Panel>
        <ul className="space-y-2">
          {hub.posts.map((p) => (
            <li key={p.id} className="flex justify-between rounded-lg border px-3 py-2">
              <span className="font-medium">{p.title}</span>
              <span className="text-xs text-muted-foreground">
                {p.platform} · {format(new Date(p.scheduledAt), "MMM d")}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

export function DesignRevisionsPanel({ workspaceId, role }: Omit<Props, "sector">) {
  const { hub, isOffline, refresh } = useDesignAgency(workspaceId, role);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Revisions</h1>
      <Panel>
        <ul className="space-y-2">
          {hub.revisions.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between rounded-lg border px-3 py-2"
            >
              <span className="font-medium">{r.title}</span>
              <div className="flex gap-2">
                <Badge>{r.status}</Badge>
                {!isOffline && workspaceId && r.status === "in_review" && role === "viewer" ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void api.designAgency
                          .updateRevision(workspaceId, r.id, { status: "approved" })
                          .then(() => refresh())
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void api.designAgency
                          .updateRevision(workspaceId, r.id, { status: "rejected" })
                          .then(() => refresh())
                      }
                    >
                      Reject
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

export function DesignTeamsPanel({
  workspaceId,
  role,
}: Omit<Props, "sector"> & { sector?: string }) {
  const { hub } = useDesignAgency(workspaceId, role);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Teams</h1>
      <Panel title={`${hub.members.length} members`}>
        <ul className="divide-y">
          {hub.members.map((m) => (
            <li key={m.userId} className="flex justify-between py-2 text-sm">
              <span>{m.name}</span>
              <Badge variant="secondary">{m.persona ?? m.workspaceRole}</Badge>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

export function DesignRolePreviewPanel({ workspaceId, sector }: Props) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">View as role</h1>
      <p className="text-sm text-muted-foreground">
        Impersonate another dashboard experience (admin only).
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {DESIGN_PREVIEW_ROLES.map((r) => (
          <Link
            key={r.persona}
            to="/dashboard/$sector"
            params={{ sector: sector ?? "design" }}
            search={{
              view: "overview",
              ws: workspaceId,
              previewRole: r.role as "manager" | "member" | "teacher" | "student" | "viewer",
            }}
            className="rounded-xl border border-border p-4 transition-all hover:border-[var(--sector-primary)] hover:shadow-md"
          >
            <p className="font-semibold">{r.label}</p>
            <p className="text-xs text-muted-foreground mt-1">Preview {r.persona} dashboard</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function DesignClientDeliverables({ workspaceId, role }: Omit<Props, "sector">) {
  const { hub } = useDesignAgency(workspaceId, role);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Deliverables</h1>
      <Panel>
        {hub.assets.length === 0 ? (
          <p className="text-muted-foreground text-sm">No deliverables yet.</p>
        ) : (
          <ul className="space-y-2">
            {hub.assets.map((a) => (
              <li key={a.id} className="rounded-lg border px-3 py-2 font-medium">
                {a.name}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export function DesignPlaceholderPanel({ title }: { title: string }) {
  return <SectorPlaceholder title={title} description="connected to your workspace data." />;
}
