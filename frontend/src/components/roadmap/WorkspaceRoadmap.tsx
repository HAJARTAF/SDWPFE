import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Flag,
  Loader2,
  Map,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  api,
  ApiClientError,
  type RoadmapItem,
  type RoadmapItemStatus,
  type RoadmapPhase,
  type WorkspaceRoadmap,
} from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { useRoadmapSocket } from "@/modules/roadmap/useRoadmapSocket";
import { cn } from "@/lib/utils";

const STATUS_COLORS: Record<RoadmapItemStatus, string> = {
  not_started: "bg-muted text-muted-foreground",
  in_progress: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
};

function hasPerm(perms: string[], p: string) {
  return perms.includes("*") || perms.includes(p);
}

function canSeeRoadmapNav(ctx?: WorkspaceContext) {
  const vis = ctx?.access.dashboardVisibility ?? [];
  return vis.includes("*") || vis.includes("roadmap") || vis.includes("milestones");
}

/** Role fallback when stored permissions predate roadmap:* (mirrors backend merge). */
function roleAllowsRoadmapRead(role?: string) {
  return ["owner", "admin", "manager", "member", "viewer"].includes(role ?? "");
}

export type StartupRoadmapPersona = "admin_tenant" | "team_leader" | "member" | "client";

function roadmapAccess(
  ctx?: WorkspaceContext,
  opts?: { startupPersona?: StartupRoadmapPersona; apiAllowed?: boolean },
) {
  const perms = ctx?.access.permissions ?? [];
  const role = ctx?.workspaceRole;
  const persona = opts?.startupPersona;
  const personaCanView =
    persona === "admin_tenant" ||
    persona === "team_leader" ||
    persona === "member" ||
    persona === "client";
  const canRead =
    opts?.apiAllowed === true ||
    hasPerm(perms, "roadmap:read") ||
    (canSeeRoadmapNav(ctx) && roleAllowsRoadmapRead(role)) ||
    personaCanView;
  const canManage =
    hasPerm(perms, "roadmap:manage") || persona === "admin_tenant" || persona === "team_leader";
  const canWrite = canManage || hasPerm(perms, "roadmap:write");
  const canContribute =
    canManage || canWrite || hasPerm(perms, "roadmap:contribute") || persona === "member";
  return {
    canRead,
    canManage,
    canWrite,
    canContribute,
    readOnly: persona === "client" || (!canContribute && !canWrite && !canManage),
  };
}

type MemberOption = { id: string; name: string };

type RoadmapStats = {
  phases: number;
  items: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  pct: number;
};

function computeStats(roadmap: WorkspaceRoadmap | null): RoadmapStats {
  if (!roadmap) {
    return { phases: 0, items: 0, completed: 0, inProgress: 0, notStarted: 0, pct: 0 };
  }
  let items = 0;
  let completed = 0;
  let inProgress = 0;
  let notStarted = 0;
  for (const phase of roadmap.phases) {
    for (const item of phase.items) {
      items += 1;
      if (item.status === "completed") completed += 1;
      else if (item.status === "in_progress") inProgress += 1;
      else notStarted += 1;
    }
  }
  const pct = items ? Math.round((completed / items) * 100) : 0;
  return {
    phases: roadmap.phases.length,
    items,
    completed,
    inProgress,
    notStarted,
    pct,
  };
}

function StatPill({
  label,
  value,
  accent,
}: {
  label: string;
  value: string | number;
  accent?: string;
}) {
  return (
    <div
      className="rounded-xl border border-border/80 bg-card/80 px-4 py-3 backdrop-blur-sm"
      style={accent ? { borderColor: accent, background: `${accent}12` } : undefined}
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function WorkspaceRoadmap({
  workspaceId,
  workspaceContext,
  projectId,
  readOnly: readOnlyProp,
  startupPersona,
  requireProjectLink,
  sector = "startup",
}: {
  workspaceId: string;
  workspaceContext?: WorkspaceContext;
  projectId?: string;
  readOnly?: boolean;
  startupPersona?: StartupRoadmapPersona;
  /** When true (startup sector), roadmap actions require a linked project. */
  requireProjectLink?: boolean;
  sector?: string;
}) {
  const linkedProjectId = projectId;
  const [apiAllowed, setApiAllowed] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const access = roadmapAccess(workspaceContext, { startupPersona, apiAllowed });
  const readOnly = readOnlyProp ?? access.readOnly;
  const startupRequiresProject = Boolean(requireProjectLink) && !linkedProjectId;

  const [roadmaps, setRoadmaps] = useState<WorkspaceRoadmap[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [expandedPhases, setExpandedPhases] = useState<Set<string>>(new Set());
  const [selectedItem, setSelectedItem] = useState<{
    phaseId: string;
    item: RoadmapItem;
  } | null>(null);
  const [commentText, setCommentText] = useState("");
  const [newPhaseName, setNewPhaseName] = useState("");
  const [newItemTitle, setNewItemTitle] = useState("");
  const [newItemPhaseId, setNewItemPhaseId] = useState<string>("");
  const [busy, setBusy] = useState(false);

  const active = useMemo(
    () => roadmaps.find((r) => r.id === activeId) ?? roadmaps[0] ?? null,
    [roadmaps, activeId],
  );

  const mergeRoadmap = useCallback(
    (updated: WorkspaceRoadmap) => {
      setRoadmaps((prev) => {
        const idx = prev.findIndex((r) => r.id === updated.id);
        if (idx < 0) return [updated, ...prev];
        const next = [...prev];
        next[idx] = updated;
        return next;
      });
      if (selectedItem && active?.id === updated.id) {
        for (const phase of updated.phases) {
          const item = phase.items.find((i) => i.id === selectedItem.item.id);
          if (item) {
            setSelectedItem({ phaseId: phase.id, item });
            break;
          }
        }
      }
    },
    [active?.id, selectedItem],
  );

  useRoadmapSocket(workspaceId, {
    onCreated: (r) => {
      setRoadmaps((prev) => (prev.some((x) => x.id === r.id) ? prev : [r, ...prev]));
      setActiveId((id) => id ?? r.id);
    },
    onUpdated: mergeRoadmap,
    onPhaseUpdated: mergeRoadmap,
    onItemUpdated: mergeRoadmap,
    onCommentAdded: mergeRoadmap,
    onDeleted: (id) => {
      setRoadmaps((prev) => prev.filter((r) => r.id !== id));
      setActiveId((cur) => (cur === id ? null : cur));
    },
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ roadmaps: list }, membersRes] = await Promise.all([
        api.roadmap.list(workspaceId, linkedProjectId ? { projectId: linkedProjectId } : undefined),
        api.workspaces.listMembers(workspaceId),
      ]);
      setRoadmaps(list);
      setActiveId((id) => {
        if (id && list.some((r) => r.id === id)) return id;
        return list[0]?.id ?? null;
      });
      setMembers(
        (membersRes.members ?? []).map((m) => ({
          id: m.user.id,
          name: m.user.name,
        })),
      );
      setApiAllowed(true);
      setForbidden(false);
      if (list[0]?.phases.length) {
        setExpandedPhases(new Set(list[0].phases.map((p) => p.id)));
      }
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 403) {
        setForbidden(true);
        setApiAllowed(false);
        setError(null);
      } else {
        setForbidden(false);
        setError(e instanceof Error ? e.message : "Failed to load roadmap");
      }
    } finally {
      setLoading(false);
    }
  }, [workspaceId, linkedProjectId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function ensureRoadmap() {
    if (active) return active;
    if (!access.canManage) return null;
    if (!linkedProjectId) {
      setError("Select a project before creating a roadmap.");
      return null;
    }
    setBusy(true);
    setError(null);
    try {
      const { roadmap } = await api.roadmap.create(workspaceId, {
        title: "Product roadmap",
        description: "",
        projectId: linkedProjectId,
      });
      setRoadmaps([roadmap]);
      setActiveId(roadmap.id);
      if (roadmap.phases?.length) {
        setExpandedPhases(new Set(roadmap.phases.map((p) => p.id)));
      }
      return roadmap;
    } catch (e) {
      const msg =
        e instanceof ApiClientError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Could not create roadmap";
      setError(msg);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPhase() {
    const rm = await ensureRoadmap();
    if (!rm || !newPhaseName.trim() || !access.canWrite) return;
    setBusy(true);
    try {
      const { roadmap } = await api.roadmap.addPhase(workspaceId, rm.id, {
        name: newPhaseName.trim(),
      });
      mergeRoadmap(roadmap);
      setNewPhaseName("");
      const phase = roadmap.phases[roadmap.phases.length - 1];
      if (phase) setExpandedPhases((s) => new Set(s).add(phase.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add phase");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddItem() {
    const rm = active ?? (await ensureRoadmap());
    const phaseId = newItemPhaseId || rm?.phases[0]?.id;
    if (!rm || !phaseId || !newItemTitle.trim() || !access.canWrite) return;
    setBusy(true);
    try {
      const { roadmap } = await api.roadmap.addItem(workspaceId, rm.id, phaseId, {
        title: newItemTitle.trim(),
        type: "task",
      });
      mergeRoadmap(roadmap);
      setNewItemTitle("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add item");
    } finally {
      setBusy(false);
    }
  }

  async function updateItemStatus(phaseId: string, item: RoadmapItem, status: RoadmapItemStatus) {
    if (!active || readOnly) return;
    setBusy(true);
    try {
      const { roadmap } = await api.roadmap.updateItem(workspaceId, active.id, phaseId, item.id, {
        status,
      });
      mergeRoadmap(roadmap);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function assignItem(phaseId: string, item: RoadmapItem, assignedTo: string) {
    if (!active || !access.canWrite) return;
    setBusy(true);
    try {
      const { roadmap } = await api.roadmap.updateItem(workspaceId, active.id, phaseId, item.id, {
        assignedTo: assignedTo || null,
      });
      mergeRoadmap(roadmap);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Assignment failed");
    } finally {
      setBusy(false);
    }
  }

  async function postComment() {
    if (!active || !selectedItem || !commentText.trim() || !access.canContribute) return;
    setBusy(true);
    try {
      const { roadmap } = await api.roadmap.addComment(
        workspaceId,
        active.id,
        selectedItem.item.id,
        commentText.trim(),
      );
      mergeRoadmap(roadmap);
      setCommentText("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Comment failed");
    } finally {
      setBusy(false);
    }
  }

  async function deleteItem(phaseId: string, itemId: string) {
    if (!active || !access.canWrite) return;
    if (!window.confirm("Delete this item?")) return;
    setBusy(true);
    try {
      const { roadmap } = await api.roadmap.deleteItem(workspaceId, active.id, phaseId, itemId);
      mergeRoadmap(roadmap);
      if (selectedItem?.item.id === itemId) setSelectedItem(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  function togglePhase(phaseId: string) {
    setExpandedPhases((prev) => {
      const next = new Set(prev);
      if (next.has(phaseId)) next.delete(phaseId);
      else next.add(phaseId);
      return next;
    });
  }

  if (startupRequiresProject) {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-center text-muted-foreground px-4">
        <Map className="h-10 w-10 opacity-60" />
        <p className="text-sm font-medium text-foreground">Select a project</p>
        <p className="text-sm max-w-md">
          Roadmaps are linked to a project. Choose an active project from the bar above, then create
          or view its roadmap.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--sector-primary)]" />
        <p className="text-sm">Loading your roadmap…</p>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="rounded-2xl border border-border bg-muted/30 p-8 text-center">
        <Map className="mx-auto h-10 w-10 text-muted-foreground" />
        <h2 className="mt-4 text-lg font-semibold">Roadmap access needed</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Your account does not have roadmap permissions yet. Ask a workspace admin to refresh your
          role, then reload this page.
        </p>
        <Button className="mt-6" variant="outline" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  const sortedPhases = [...(active?.phases ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const stats = computeStats(active);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div
        className="relative overflow-hidden rounded-2xl border border-border p-6 md:p-8"
        style={{
          background:
            "linear-gradient(135deg, var(--sector-glow) 0%, transparent 55%), hsl(var(--card))",
        }}
      >
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-[var(--sector-primary)]" />
              Live collaborative plan
            </div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
              {active?.title ?? "Product roadmap"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {active?.description?.trim() ||
                "Phases, milestones, and tasks — project tasks from the board appear here and stay in sync."}
            </p>
          </div>
          {roadmaps.length > 1 ? (
            <Select value={active?.id ?? ""} onValueChange={setActiveId}>
              <SelectTrigger className="w-[220px] bg-background/80">
                <SelectValue placeholder="Select roadmap" />
              </SelectTrigger>
              <SelectContent>
                {roadmaps.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>

        {active ? (
          <div className="relative mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatPill label="Phases" value={stats.phases} />
            <StatPill label="Work items" value={stats.items} />
            <StatPill label="In progress" value={stats.inProgress} accent="oklch(0.75 0.15 75)" />
            <StatPill label="Complete" value={`${stats.pct}%`} accent="oklch(0.65 0.17 145)" />
          </div>
        ) : null}

        {active && stats.items > 0 ? (
          <div className="relative mt-4">
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>Delivery progress</span>
              <span>
                {stats.completed} / {stats.items} done
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${stats.pct}%`,
                  background: "var(--sector-primary)",
                }}
              />
            </div>
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
          {error}
        </p>
      ) : null}

      {!active && access.canManage ? (
        <div className="rounded-2xl border border-dashed border-[var(--sector-primary)]/40 bg-[var(--sector-glow)] p-8 text-center">
          <Target className="mx-auto h-12 w-12 text-[var(--sector-primary)]" />
          <h2 className="mt-4 text-xl font-semibold">Start your roadmap</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
            Break work into phases — discovery, build, launch — then add milestones and tasks your
            team can own. Everyone sees updates instantly.
          </p>
          <ol className="mx-auto mt-6 max-w-md space-y-2 text-left text-sm text-muted-foreground">
            <li className="flex gap-2">
              <Flag className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sector-primary)]" />
              Create phases that match how you ship
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sector-primary)]" />
              Add tasks and assign owners
            </li>
            <li className="flex gap-2">
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sector-primary)]" />
              Track status and discuss in comments
            </li>
          </ol>
          <Button className="mt-8" disabled={busy} onClick={() => void ensureRoadmap()}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Plus className="mr-2 h-4 w-4" />
            )}
            Create roadmap
          </Button>
        </div>
      ) : null}

      {!active && !access.canManage ? (
        <Panel title="No roadmap yet">
          <p className="text-sm text-muted-foreground">
            Your team has not created a roadmap for this workspace yet. Ask a lead or admin to set
            one up.
          </p>
        </Panel>
      ) : null}

      {active ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            {!readOnly && access.canWrite ? (
              <Panel title="Add phase" className="border-dashed">
                <div className="flex gap-2">
                  <Input
                    placeholder="Phase name (e.g. Q2 Launch)"
                    value={newPhaseName}
                    onChange={(e) => setNewPhaseName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && void handleAddPhase()}
                  />
                  <Button
                    disabled={busy || !newPhaseName.trim()}
                    onClick={() => void handleAddPhase()}
                  >
                    Add
                  </Button>
                </div>
              </Panel>
            ) : null}

            {sortedPhases.length === 0 ? (
              <Panel title="Phases">
                <p className="text-sm text-muted-foreground">No phases yet.</p>
              </Panel>
            ) : (
              <div className="relative space-y-0 pl-2">
                <div className="absolute left-[11px] top-3 bottom-3 w-px bg-border" aria-hidden />
                {sortedPhases.map((phase, index) => (
                  <PhaseBlock
                    key={phase.id}
                    phase={phase}
                    index={index}
                    expanded={expandedPhases.has(phase.id)}
                    onToggle={() => togglePhase(phase.id)}
                    readOnly={readOnly}
                    canWrite={access.canWrite}
                    canContribute={access.canContribute}
                    members={members}
                    workspaceId={workspaceId}
                    sector={sector}
                    projectId={linkedProjectId}
                    onSelectItem={(item) => setSelectedItem({ phaseId: phase.id, item })}
                    selectedItemId={selectedItem?.item.id}
                    onStatusChange={(item, status) => void updateItemStatus(phase.id, item, status)}
                    onAssign={(item, userId) => void assignItem(phase.id, item, userId)}
                    onDelete={(itemId) => void deleteItem(phase.id, itemId)}
                  />
                ))}
              </div>
            )}

            {!readOnly && access.canWrite && sortedPhases.length > 0 ? (
              <Panel title="Add item" className="border-dashed">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Select
                    value={newItemPhaseId || sortedPhases[0]?.id}
                    onValueChange={setNewItemPhaseId}
                  >
                    <SelectTrigger className="sm:w-[180px]">
                      <SelectValue placeholder="Phase" />
                    </SelectTrigger>
                    <SelectContent>
                      {sortedPhases.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    className="flex-1"
                    placeholder="Item title"
                    value={newItemTitle}
                    onChange={(e) => setNewItemTitle(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && void handleAddItem()}
                  />
                  <Button
                    disabled={busy || !newItemTitle.trim()}
                    onClick={() => void handleAddItem()}
                  >
                    Add item
                  </Button>
                </div>
              </Panel>
            ) : null}
          </div>

          <ItemDetailPanel
            item={selectedItem?.item ?? null}
            readOnly={readOnly}
            canContribute={access.canContribute}
            commentText={commentText}
            onCommentChange={setCommentText}
            onPostComment={() => void postComment()}
            busy={busy}
            workspaceId={workspaceId}
            sector={sector}
            projectId={linkedProjectId}
          />
        </div>
      ) : null}
    </div>
  );
}

const PHASE_STATUS_STYLE: Record<string, string> = {
  not_started: "bg-muted",
  in_progress: "bg-amber-500",
  completed: "bg-emerald-500",
};

function PhaseBlock({
  phase,
  index,
  expanded,
  onToggle,
  readOnly,
  canWrite,
  canContribute,
  members,
  workspaceId,
  sector,
  projectId,
  onSelectItem,
  selectedItemId,
  onStatusChange,
  onAssign,
  onDelete,
}: {
  phase: RoadmapPhase;
  index: number;
  expanded: boolean;
  onToggle: () => void;
  readOnly: boolean;
  canWrite: boolean;
  canContribute: boolean;
  members: MemberOption[];
  workspaceId: string;
  sector: string;
  projectId?: string;
  onSelectItem: (item: RoadmapItem) => void;
  selectedItemId?: string;
  onStatusChange: (item: RoadmapItem, status: RoadmapItemStatus) => void;
  onAssign: (item: RoadmapItem, userId: string) => void;
  onDelete: (itemId: string) => void;
}) {
  const done = phase.items.filter((i) => i.status === "completed").length;
  const phasePct = phase.items.length ? Math.round((done / phase.items.length) * 100) : 0;

  return (
    <div className="relative pb-6 pl-8">
      <div
        className={cn(
          "absolute left-0 top-5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-background text-[10px] font-bold",
          PHASE_STATUS_STYLE[phase.status] ?? "bg-muted",
        )}
        style={{ color: phase.status === "not_started" ? "inherit" : "white" }}
      >
        {index + 1}
      </div>
      <Panel
        title={phase.name}
        subtitle={
          phase.startDate || phase.endDate
            ? `${phase.startDate ? new Date(phase.startDate).toLocaleDateString() : "—"} → ${phase.endDate ? new Date(phase.endDate).toLocaleDateString() : "—"} · ${phase.items.length} items`
            : `${phase.items.length} items · ${phasePct}% complete`
        }
        className="shadow-sm"
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="capitalize">
            {phase.status.replace("_", " ")}
          </Badge>
          {phase.items.length > 0 ? (
            <div className="flex min-w-[120px] flex-1 items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${phasePct}%` }}
                />
              </div>
              <span className="text-xs tabular-nums text-muted-foreground">{phasePct}%</span>
            </div>
          ) : null}
          <button
            type="button"
            className="ml-auto flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            onClick={onToggle}
          >
            {expanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            {expanded ? "Hide" : "Show"} items
          </button>
        </div>
        {expanded ? (
          <ul className="space-y-2">
            {phase.items.length === 0 ? (
              <li className="text-sm text-muted-foreground">No items in this phase.</li>
            ) : (
              phase.items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "flex flex-col gap-2 rounded-lg border p-3 transition-colors sm:flex-row sm:items-center",
                    selectedItemId === item.id && "border-primary/50 bg-primary/5",
                  )}
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => onSelectItem(item)}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{item.title}</p>
                      {item.startupTaskId ? (
                        <Badge variant="secondary" className="text-[10px] font-normal">
                          Task board
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.type}
                      {item.assignedToName ? ` · ${item.assignedToName}` : ""}
                      {item.dueDate ? ` · due ${new Date(item.dueDate).toLocaleDateString()}` : ""}
                      {item.startupTaskStatus
                        ? ` · board: ${item.startupTaskStatus.replace(/_/g, " ")}`
                        : ""}
                      {item.startupTaskPriority ? ` · ${item.startupTaskPriority}` : ""}
                    </p>
                    {item.startupTaskId ? (
                      <Link
                        to="/dashboard/$sector"
                        params={{ sector }}
                        search={{
                          view: "tasks",
                          ws: workspaceId,
                          ...(projectId ? { projectId } : {}),
                        }}
                        className="mt-1 inline-block text-xs text-primary underline-offset-2 hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Open on task board
                      </Link>
                    ) : null}
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={STATUS_COLORS[item.status]}>
                      {item.status.replace("_", " ")}
                    </Badge>
                    {(canContribute || canWrite) && !readOnly ? (
                      <Select
                        value={item.status}
                        onValueChange={(v) => onStatusChange(item, v as RoadmapItemStatus)}
                      >
                        <SelectTrigger className="h-8 w-[130px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="not_started">Not started</SelectItem>
                          <SelectItem value="in_progress">In progress</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : null}
                    {canWrite && !readOnly ? (
                      <Select
                        value={item.assignedTo ?? "__none"}
                        onValueChange={(v) => onAssign(item, v === "__none" ? "" : v)}
                      >
                        <SelectTrigger className="h-8 w-[140px]">
                          <SelectValue placeholder="Assign" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none">Unassigned</SelectItem>
                          {members.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                    {canWrite && !readOnly ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => onDelete(item.id)}
                        title="Delete item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))
            )}
          </ul>
        ) : null}
      </Panel>
    </div>
  );
}

function ItemDetailPanel({
  item,
  readOnly,
  canContribute,
  commentText,
  onCommentChange,
  onPostComment,
  busy,
  workspaceId,
  sector,
  projectId,
}: {
  item: RoadmapItem | null;
  readOnly: boolean;
  canContribute: boolean;
  commentText: string;
  onCommentChange: (v: string) => void;
  onPostComment: () => void;
  busy: boolean;
  workspaceId: string;
  sector: string;
  projectId?: string;
}) {
  if (!item) {
    return (
      <Panel title="Details" className="border-dashed bg-muted/20">
        <Map className="mb-2 h-8 w-8 text-muted-foreground/60" />
        <p className="text-sm text-muted-foreground">
          Select a milestone or task to see comments, activity, and collaboration history.
        </p>
      </Panel>
    );
  }

  return (
    <div className="space-y-4 lg:sticky lg:top-4">
      <Panel title={item.title}>
        {item.description ? (
          <p className="mb-3 text-sm text-muted-foreground whitespace-pre-wrap">
            {item.description}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge className={STATUS_COLORS[item.status]}>{item.status}</Badge>
          <Badge variant="outline">{item.type}</Badge>
          {item.startupTaskId ? <Badge variant="secondary">Synced task</Badge> : null}
        </div>
        {item.startupTaskId ? (
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={{
              view: "tasks",
              ws: workspaceId,
              ...(projectId ? { projectId } : {}),
            }}
            className="mt-3 inline-block text-sm text-primary underline-offset-2 hover:underline"
          >
            View on task board
          </Link>
        ) : null}
      </Panel>

      <Panel title="Comments">
        <ul className="mb-3 max-h-48 space-y-2 overflow-y-auto">
          {(item.comments ?? []).length === 0 ? (
            <li className="text-sm text-muted-foreground">No comments yet.</li>
          ) : (
            (item.comments ?? []).map((c) => (
              <li key={c.id} className="rounded-md bg-muted/50 px-2 py-1.5 text-sm">
                <span className="font-medium">{c.userName ?? "User"}</span>
                <p className="mt-0.5">{c.message}</p>
              </li>
            ))
          )}
        </ul>
        {canContribute && !readOnly ? (
          <div className="space-y-2">
            <Textarea
              placeholder="Add a comment…"
              rows={3}
              value={commentText}
              onChange={(e) => onCommentChange(e.target.value)}
            />
            <Button size="sm" disabled={busy || !commentText.trim()} onClick={onPostComment}>
              Post comment
            </Button>
          </div>
        ) : null}
      </Panel>

      {(item.activityLog ?? []).length > 0 ? (
        <Panel title="Activity">
          <ul className="max-h-40 space-y-2 overflow-y-auto text-xs text-muted-foreground">
            {[...(item.activityLog ?? [])].reverse().map((a, i) => (
              <li key={a.id ?? i}>
                <span className="font-medium text-foreground">{a.action}</span>
                {" · "}
                {new Date(a.timestamp).toLocaleString()}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
