import { useState } from "react";
import { format } from "date-fns";
import { Copy, Archive, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/dashboard/widgets";
import { api, type MarketingPlan } from "@/lib/api";
import { useMarketingHub } from "@/modules/design/useMarketingHub";
import { cn } from "@/lib/utils";

const PLAN_FIELDS: Array<{ key: keyof MarketingPlan; label: string; multiline?: boolean }> = [
  { key: "campaignObjective", label: "Campaign objective", multiline: true },
  { key: "targetAudience", label: "Target audience", multiline: true },
  { key: "marketPositioning", label: "Market positioning", multiline: true },
  { key: "brandingDirection", label: "Branding direction", multiline: true },
  { key: "communicationStrategy", label: "Communication strategy", multiline: true },
  { key: "platformsStrategy", label: "Platforms strategy", multiline: true },
  { key: "advertisingStrategy", label: "Advertising strategy", multiline: true },
  { key: "contentStrategy", label: "Content strategy", multiline: true },
  { key: "budgetPlanning", label: "Budget planning", multiline: true },
  { key: "kpiGoals", label: "KPI goals", multiline: true },
  { key: "notes", label: "Notes", multiline: true },
];

export function MkMarketingPlan({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh } = useMarketingHub(workspaceId);
  const plans = hub.plans ?? [];
  const [selectedId, setSelectedId] = useState(plans[0]?.id ?? "");
  const [showNew, setShowNew] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const selected = plans.find((p) => p.id === selectedId) ?? plans[0];
  const [draft, setDraft] = useState<Partial<MarketingPlan>>({});

  const active = selected ? { ...selected, ...draft } : null;

  async function createPlan() {
    if (!workspaceId || !newTitle.trim()) return;
    const { plan } = await api.marketingManager.createPlan(workspaceId, {
      title: newTitle,
      status: "draft",
      plannedBudget: 20000,
      launchPhases: [
        { name: "Phase 1 — Awareness", status: "planned" },
        { name: "Phase 2 — Launch", status: "planned" },
      ],
    });
    setNewTitle("");
    setShowNew(false);
    setSelectedId(plan.id);
    await refresh();
  }

  async function savePlan() {
    if (!workspaceId || !selected) return;
    await api.marketingManager.updatePlan(workspaceId, selected.id, draft);
    setDraft({});
    await refresh();
  }

  async function duplicate() {
    if (!workspaceId || !selected) return;
    const { plan } = await api.marketingManager.duplicatePlan(workspaceId, selected.id);
    setSelectedId(plan.id);
    await refresh();
  }

  async function archive() {
    if (!workspaceId || !selected) return;
    await api.marketingManager.archivePlan(workspaceId, selected.id);
    await refresh();
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Marketing Plan Center</h1>
          <p className="text-sm text-muted-foreground">
            Complete strategic plans — objectives, positioning, channels, budget, KPIs, and roadmap.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setShowNew(true)}
          style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
        >
          <Plus className="mr-2 h-4 w-4" /> New plan
        </Button>
      </div>

      {showNew && (
        <Panel title="Create marketing plan">
          <div className="flex gap-2">
            <Input
              placeholder="Plan title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <Button onClick={() => void createPlan()}>Create</Button>
          </div>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-4">
        <div className="space-y-2 lg:col-span-1">
          {plans.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedId(p.id);
                setDraft({});
              }}
              className={cn(
                "w-full rounded-lg border p-3 text-left text-sm transition-all",
                selectedId === p.id
                  ? "border-[var(--sector-primary)] bg-[var(--sector-primary)]/5"
                  : "border-border hover:bg-muted/50",
              )}
            >
              <p className="font-medium">{p.title}</p>
              <Badge variant="outline" className="mt-1 capitalize text-xs">
                {p.status}
              </Badge>
            </button>
          ))}
          {!plans.length && <p className="text-sm text-muted-foreground">No plans yet.</p>}
        </div>

        {active && (
          <div className="lg:col-span-3 space-y-6">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => void duplicate()}>
                <Copy className="mr-1 h-3 w-3" /> Duplicate
              </Button>
              <Button size="sm" variant="outline" onClick={() => void archive()}>
                <Archive className="mr-1 h-3 w-3" /> Archive
              </Button>
              <Button size="sm" onClick={() => void savePlan()}>
                Save plan
              </Button>
            </div>

            <Panel
              title={active.title}
              subtitle={
                active.plannedBudget
                  ? `Planned budget $${active.plannedBudget.toLocaleString()}`
                  : undefined
              }
            >
              <div className="grid gap-3 sm:grid-cols-2">
                {PLAN_FIELDS.map((f) => (
                  <div key={f.key} className={f.multiline ? "sm:col-span-2" : ""}>
                    <label className="text-xs font-medium text-muted-foreground">{f.label}</label>
                    {f.multiline ? (
                      <textarea
                        className="mt-1 flex min-h-[64px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={String(draft[f.key] ?? active[f.key] ?? "")}
                        onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                      />
                    ) : (
                      <Input
                        className="mt-1"
                        value={String(draft[f.key] ?? active[f.key] ?? "")}
                        onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                      />
                    )}
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="Marketing roadmap" subtitle="Phases, milestones, launches">
              <div className="relative border-l-2 border-[var(--sector-primary)]/30 pl-6 space-y-6">
                {(active.launchPhases ?? []).map((phase, i) => (
                  <div key={i} className="relative">
                    <span className="absolute -left-[29px] top-1 h-3 w-3 rounded-full bg-[var(--sector-primary)]" />
                    <p className="font-medium">{phase.name}</p>
                    <p className="text-xs text-muted-foreground">{phase.goals}</p>
                    {phase.startDate && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {format(new Date(phase.startDate), "MMM d")}
                        {phase.endDate ? ` → ${format(new Date(phase.endDate), "MMM d")}` : ""}
                      </p>
                    )}
                    <Badge variant="outline" className="mt-1 capitalize text-xs">
                      {phase.status ?? "planned"}
                    </Badge>
                  </div>
                ))}
                {(active.milestones ?? []).map((m, i) => (
                  <div key={`m-${i}`} className="relative">
                    <span className="absolute -left-[29px] top-1 h-3 w-3 rounded-full border-2 border-[var(--sector-primary)] bg-background" />
                    <p className="font-medium">{m.title}</p>
                    {m.dueDate && (
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(m.dueDate), "MMM d, yyyy")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}
