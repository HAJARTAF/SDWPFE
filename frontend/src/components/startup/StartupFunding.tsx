import { useCallback, useEffect, useMemo, useState } from "react";
import { DollarSign, Pencil, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import {
  api,
  ApiClientError,
  type StartupHub,
  type StartupKpi,
  type StartupProject,
} from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  StartupPageHeader,
  StartupEmpty,
  StartupLoading,
  StartupStatCard,
} from "@/modules/startup/startupShared";
import { toast } from "sonner";
import type { StartupPersona } from "@/modules/startup/startupRoles";

type WorkspaceMember = {
  id: string;
  workspaceRole: string;
  user: { id: string; name: string; email: string };
};

const FINANCE_TYPES = new Set(["runway", "expense", "investment"]);

function money(n: number) {
  return `$${Math.round(n).toLocaleString()}`;
}

function pct(actual: number, budget: number) {
  if (!budget) return 0;
  return Math.min(100, Math.round((actual / budget) * 100));
}

function kpiMeta(k: StartupKpi) {
  const d = k.comparisonData ?? {};
  return {
    investor: String(d.investor ?? d.source ?? "").trim(),
    notes: String(d.notes ?? "").trim(),
    category: String(d.category ?? d.expenseCategory ?? "").trim(),
    round: String(d.round ?? "").trim(),
  };
}

function projectTitle(projects: StartupProject[], projectId?: string) {
  if (!projectId) return "Workspace";
  return projects.find((p) => p.id === projectId)?.title ?? "Project";
}

const emptyProjectForm = {
  estimatedBudget: "",
  actualCost: "",
  assignedProductManager: "",
  category: "product",
  status: "planning",
};

export function StartupFunding({
  hub,
  workspaceId,
  persona,
  onHubRefresh,
}: {
  hub: StartupHub;
  workspaceId: string;
  persona: StartupPersona;
  onHubRefresh?: () => Promise<void>;
}) {
  const canManageFunding = persona === "admin_tenant" || persona === "team_leader";
  const readOnlyView = !canManageFunding;
  const [projects, setProjects] = useState<StartupProject[]>(hub.projects);
  const [financeKpis, setFinanceKpis] = useState<StartupKpi[]>(hub.funding.runwayKpis);
  const [members, setMembers] = useState<WorkspaceMember[]>(hub.members);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editProjectId, setEditProjectId] = useState<string | null>(null);
  const [projectForm, setProjectForm] = useState(emptyProjectForm);

  const [runwayMonths, setRunwayMonths] = useState("");
  const [runwayNotes, setRunwayNotes] = useState("");

  const [invName, setInvName] = useState("");
  const [invAmount, setInvAmount] = useState("");
  const [invInvestor, setInvInvestor] = useState("");
  const [invRound, setInvRound] = useState("");
  const [invProjectId, setInvProjectId] = useState("");
  const [invNotes, setInvNotes] = useState("");

  const [expName, setExpName] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expCategory, setExpCategory] = useState("");
  const [expProjectId, setExpProjectId] = useState("");
  const [expNotes, setExpNotes] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ projects: p }, { kpis }, { members: roster }] = await Promise.all([
        api.startup.listProjects(workspaceId),
        api.startup.listKpis(workspaceId),
        api.workspaces.listMembers(workspaceId),
      ]);
      setProjects(p);
      setFinanceKpis(kpis.filter((k) => FINANCE_TYPES.has(k.metricType ?? "")));
      setMembers(roster);
      await onHubRefresh?.();
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not load funding data";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, onHubRefresh]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(() => {
    const estimatedBudget = projects.reduce((s, p) => s + (p.estimatedBudget ?? 0), 0);
    const actualCost = projects.reduce((s, p) => s + (p.actualCost ?? 0), 0);
    return { estimatedBudget, actualCost };
  }, [projects]);

  const runwayKpis = useMemo(
    () =>
      [...financeKpis]
        .filter((k) => k.metricType === "runway")
        .sort(
          (a, b) => new Date(b.generatedAt ?? 0).getTime() - new Date(a.generatedAt ?? 0).getTime(),
        ),
    [financeKpis],
  );
  const investments = useMemo(
    () =>
      [...financeKpis]
        .filter((k) => k.metricType === "investment")
        .sort(
          (a, b) => new Date(b.generatedAt ?? 0).getTime() - new Date(a.generatedAt ?? 0).getTime(),
        ),
    [financeKpis],
  );
  const expenses = useMemo(
    () =>
      [...financeKpis]
        .filter((k) => k.metricType === "expense")
        .sort(
          (a, b) => new Date(b.generatedAt ?? 0).getTime() - new Date(a.generatedAt ?? 0).getTime(),
        ),
    [financeKpis],
  );

  const latestRunway = runwayKpis[0];
  const totalInvested = investments.reduce((s, k) => s + k.metricValue, 0);
  const totalExpenses = expenses.reduce((s, k) => s + k.metricValue, 0);
  const remainingBudget = Math.max(0, totals.estimatedBudget - totals.actualCost);

  const pmOptions = members.filter((m) => ["manager", "admin", "owner"].includes(m.workspaceRole));

  function openProjectEdit(p: StartupProject) {
    setEditProjectId(p.id);
    setProjectForm({
      estimatedBudget: String(p.estimatedBudget ?? 0),
      actualCost: String(p.actualCost ?? 0),
      assignedProductManager: p.assignedProductManager ?? p.productManager?.id ?? "",
      category: p.category ?? "product",
      status: p.status ?? "planning",
    });
  }

  async function saveProjectFinancials(e: React.FormEvent) {
    e.preventDefault();
    if (!editProjectId) return;
    setSaving(true);
    try {
      const { project } = await api.startup.updateProject(workspaceId, editProjectId, {
        estimatedBudget: Number(projectForm.estimatedBudget) || 0,
        actualCost: Number(projectForm.actualCost) || 0,
        assignedProductManager: projectForm.assignedProductManager || null,
        category: projectForm.category,
        status: projectForm.status,
      });
      setProjects((prev) => prev.map((p) => (p.id === project.id ? project : p)));
      setEditProjectId(null);
      toast.success("Project financials updated");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not update project");
    } finally {
      setSaving(false);
    }
  }

  async function recordRunway(e: React.FormEvent) {
    e.preventDefault();
    const months = Number(runwayMonths);
    if (Number.isNaN(months) || months < 0) {
      toast.error("Enter runway in months");
      return;
    }
    setSaving(true);
    try {
      await api.startup.createKpi(workspaceId, {
        metricName: "Cash runway",
        metricValue: months,
        metricType: "runway",
        comparisonData: { notes: runwayNotes.trim() },
      });
      setRunwayMonths("");
      setRunwayNotes("");
      toast.success("Runway recorded");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not record runway");
    } finally {
      setSaving(false);
    }
  }

  async function addInvestment(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(invAmount);
    if (!invName.trim() || Number.isNaN(amount) || amount <= 0) {
      toast.error("Investment name and amount are required");
      return;
    }
    setSaving(true);
    try {
      await api.startup.createKpi(workspaceId, {
        metricName: invName.trim(),
        metricValue: amount,
        metricType: "investment",
        projectId: invProjectId || undefined,
        comparisonData: {
          investor: invInvestor.trim(),
          round: invRound.trim(),
          notes: invNotes.trim(),
        },
      });
      setInvName("");
      setInvAmount("");
      setInvInvestor("");
      setInvRound("");
      setInvProjectId("");
      setInvNotes("");
      toast.success("Investment added");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not add investment");
    } finally {
      setSaving(false);
    }
  }

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(expAmount);
    if (!expName.trim() || Number.isNaN(amount) || amount <= 0) {
      toast.error("Expense name and amount are required");
      return;
    }
    setSaving(true);
    try {
      await api.startup.createKpi(workspaceId, {
        metricName: expName.trim(),
        metricValue: amount,
        metricType: "expense",
        projectId: expProjectId || undefined,
        comparisonData: {
          category: expCategory.trim(),
          notes: expNotes.trim(),
        },
      });
      setExpName("");
      setExpAmount("");
      setExpCategory("");
      setExpProjectId("");
      setExpNotes("");
      toast.success("Expense recorded");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not record expense");
    } finally {
      setSaving(false);
    }
  }

  async function removeKpi(kpiId: string) {
    setSaving(true);
    try {
      await api.startup.deleteKpi(workspaceId, kpiId);
      toast.success("Entry removed");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not delete entry");
    } finally {
      setSaving(false);
    }
  }

  if (loading && projects.length === 0) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Finance"
        title="Funding tracker"
        description={
          canManageFunding
            ? "You own financial planning here: set estimated budgets, actual spend, runway, investments, and expenses per project."
            : "Budgets, spend, runway, and investments are entered by the product manager. You can review totals below."
        }
      />

      {readOnlyView ? (
        <p className="text-sm text-muted-foreground rounded-lg border border-dashed border-border bg-muted/30 px-4 py-3">
          Only the <span className="font-medium text-foreground">product manager</span> can add or
          change estimated budgets, actual costs, runway, investments, and expenses. Ask your PM to
          update figures in this workspace.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StartupStatCard label="Estimated budget" value={money(totals.estimatedBudget)} />
        <StartupStatCard label="Actual cost" value={money(totals.actualCost)} />
        <StartupStatCard
          label="Budget remaining"
          value={money(remainingBudget)}
          hint={
            totals.estimatedBudget
              ? `${pct(totals.actualCost, totals.estimatedBudget)}% utilized`
              : undefined
          }
        />
        <StartupStatCard
          label="Runway (months)"
          value={latestRunway ? String(latestRunway.metricValue) : "—"}
          hint={
            latestRunway?.generatedAt
              ? `Updated ${new Date(latestRunway.generatedAt).toLocaleDateString()}`
              : "Not recorded yet"
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <StartupStatCard
          label="Total investments"
          value={money(totalInvested)}
          hint={`${investments.length} entr${investments.length === 1 ? "y" : "ies"}`}
        />
        <StartupStatCard
          label="Recorded expenses"
          value={money(totalExpenses)}
          hint={`${expenses.length} entr${expenses.length === 1 ? "y" : "ies"}`}
        />
      </div>

      {canManageFunding ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Record runway">
            <form onSubmit={recordRunway} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="runway-months">Months of runway</Label>
                <Input
                  id="runway-months"
                  type="number"
                  min={0}
                  step={0.5}
                  value={runwayMonths}
                  onChange={(e) => setRunwayMonths(e.target.value)}
                  placeholder="e.g. 12"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="runway-notes">Notes (optional)</Label>
                <Textarea
                  id="runway-notes"
                  rows={2}
                  value={runwayNotes}
                  onChange={(e) => setRunwayNotes(e.target.value)}
                  placeholder="Assumptions, burn rate, next raise…"
                />
              </div>
              <Button type="submit" size="sm" disabled={saving}>
                Save runway
              </Button>
            </form>
          </Panel>

          <Panel title="Add investment">
            <form onSubmit={addInvestment} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="inv-name">Label</Label>
                <Input
                  id="inv-name"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="Seed round, SAFE, grant…"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="inv-amount">Amount ($)</Label>
                  <Input
                    id="inv-amount"
                    type="number"
                    min={0}
                    value={invAmount}
                    onChange={(e) => setInvAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="inv-round">Round</Label>
                  <Input
                    id="inv-round"
                    value={invRound}
                    onChange={(e) => setInvRound(e.target.value)}
                    placeholder="Pre-seed"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="inv-investor">Investor / source</Label>
                <Input
                  id="inv-investor"
                  value={invInvestor}
                  onChange={(e) => setInvInvestor(e.target.value)}
                  placeholder="Angel, VC, accelerator…"
                />
              </div>
              <ProjectSelect
                id="inv-project"
                projects={projects}
                value={invProjectId}
                onChange={setInvProjectId}
              />
              <Button type="submit" size="sm" disabled={saving} className="gap-1">
                <TrendingUp className="h-3.5 w-3.5" />
                Add investment
              </Button>
            </form>
          </Panel>

          <Panel title="Record expense">
            <form onSubmit={addExpense} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="exp-name">Description</Label>
                <Input
                  id="exp-name"
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  placeholder="Hosting, payroll, ads…"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="exp-amount">Amount ($)</Label>
                  <Input
                    id="exp-amount"
                    type="number"
                    min={0}
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="exp-cat">Category</Label>
                  <Input
                    id="exp-cat"
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    placeholder="Ops, marketing"
                  />
                </div>
              </div>
              <ProjectSelect
                id="exp-project"
                projects={projects}
                value={expProjectId}
                onChange={setExpProjectId}
              />
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                variant="secondary"
                className="gap-1"
              >
                <TrendingDown className="h-3.5 w-3.5" />
                Record expense
              </Button>
            </form>
          </Panel>
        </div>
      ) : null}

      <Panel title="Projects — budget vs actual">
        {projects.length === 0 ? (
          <StartupEmpty message="Create a project first, then set its budget and spend here." />
        ) : (
          <div className="space-y-3">
            {projects.map((p) => {
              const budget = p.estimatedBudget ?? 0;
              const actual = p.actualCost ?? 0;
              const utilization = pct(actual, budget);
              const isEditing = editProjectId === p.id;
              return (
                <div
                  key={p.id}
                  className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-sm">{p.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {p.productManager?.name ? `PM: ${p.productManager.name}` : "No PM assigned"}
                        {" · "}
                        {p.category ?? "product"} · {p.status ?? "planning"}
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <span className="font-medium">{money(actual)}</span>
                      <span className="text-muted-foreground"> / {money(budget)}</span>
                      {budget > 0 ? (
                        <p className="text-xs text-muted-foreground">{utilization}% spent</p>
                      ) : null}
                    </div>
                  </div>
                  {budget > 0 ? (
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          utilization >= 90
                            ? "bg-destructive"
                            : utilization >= 70
                              ? "bg-amber-500"
                              : "bg-primary"
                        }`}
                        style={{ width: `${utilization}%` }}
                      />
                    </div>
                  ) : null}
                  {canManageFunding && !isEditing ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1"
                      onClick={() => openProjectEdit(p)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit budget & details
                    </Button>
                  ) : null}
                  {canManageFunding && isEditing ? (
                    <form
                      onSubmit={saveProjectFinancials}
                      className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-border/50"
                    >
                      <div className="space-y-1">
                        <Label>Estimated budget ($)</Label>
                        <Input
                          type="number"
                          min={0}
                          value={projectForm.estimatedBudget}
                          onChange={(e) =>
                            setProjectForm((f) => ({ ...f, estimatedBudget: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Actual cost ($)</Label>
                        <Input
                          type="number"
                          min={0}
                          value={projectForm.actualCost}
                          onChange={(e) =>
                            setProjectForm((f) => ({ ...f, actualCost: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Product manager</Label>
                        <select
                          className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                          value={projectForm.assignedProductManager}
                          onChange={(e) =>
                            setProjectForm((f) => ({
                              ...f,
                              assignedProductManager: e.target.value,
                            }))
                          }
                        >
                          <option value="">Unassigned</option>
                          {pmOptions.map((m) => (
                            <option key={m.user.id} value={m.user.id}>
                              {m.user.name} ({m.workspaceRole})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label>Category</Label>
                        <select
                          className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                          value={projectForm.category}
                          onChange={(e) =>
                            setProjectForm((f) => ({ ...f, category: e.target.value }))
                          }
                        >
                          {[
                            "product",
                            "feature",
                            "platform",
                            "infrastructure",
                            "growth",
                            "other",
                          ].map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label>Project status</Label>
                        <select
                          className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                          value={projectForm.status}
                          onChange={(e) =>
                            setProjectForm((f) => ({ ...f, status: e.target.value }))
                          }
                        >
                          {["planning", "active", "paused", "released", "archived"].map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex gap-2 sm:col-span-2">
                        <Button type="submit" size="sm" disabled={saving}>
                          Save
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditProjectId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <FinanceEntryList
          title="Investments"
          icon={<Wallet className="h-4 w-4" />}
          empty="No investments recorded yet."
          items={investments}
          projects={projects}
          canEdit={canManageFunding}
          saving={saving}
          onDelete={removeKpi}
          renderExtra={(k) => {
            const { investor, round, notes } = kpiMeta(k);
            return (
              <>
                {investor ? <span>Source: {investor}</span> : null}
                {round ? (
                  <Badge variant="outline" className="text-[10px]">
                    {round}
                  </Badge>
                ) : null}
                {notes ? (
                  <p className="text-xs text-muted-foreground col-span-full">{notes}</p>
                ) : null}
              </>
            );
          }}
        />
        <FinanceEntryList
          title="Expenses"
          icon={<DollarSign className="h-4 w-4" />}
          empty="No expenses recorded yet."
          items={expenses}
          projects={projects}
          canEdit={canManageFunding}
          saving={saving}
          onDelete={removeKpi}
          renderExtra={(k) => {
            const { category, notes } = kpiMeta(k);
            return (
              <>
                {category ? (
                  <Badge variant="secondary" className="text-[10px]">
                    {category}
                  </Badge>
                ) : null}
                {notes ? (
                  <p className="text-xs text-muted-foreground col-span-full">{notes}</p>
                ) : null}
              </>
            );
          }}
        />
      </div>

      {runwayKpis.length > 1 ? (
        <Panel title="Runway history">
          <ul className="text-sm space-y-2">
            {runwayKpis.map((k) => (
              <li key={k.id} className="flex justify-between gap-2">
                <span>
                  {k.metricValue} months
                  {kpiMeta(k).notes ? ` — ${kpiMeta(k).notes}` : ""}
                </span>
                <span className="text-muted-foreground shrink-0">
                  {k.generatedAt ? new Date(k.generatedAt).toLocaleDateString() : ""}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

function ProjectSelect({
  id,
  projects,
  value,
  onChange,
}: {
  id: string;
  projects: StartupProject[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>Link to project (optional)</Label>
      <select
        id={id}
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Workspace-wide</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </select>
    </div>
  );
}

function FinanceEntryList({
  title,
  icon,
  empty,
  items,
  projects,
  canEdit,
  saving,
  onDelete,
  renderExtra,
}: {
  title: string;
  icon: React.ReactNode;
  empty: string;
  items: StartupKpi[];
  projects: StartupProject[];
  canEdit: boolean;
  saving: boolean;
  onDelete: (id: string) => void;
  renderExtra: (k: StartupKpi) => React.ReactNode;
}) {
  return (
    <Panel title={title}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((k) => (
            <li
              key={k.id}
              className="flex items-start justify-between gap-2 rounded-md border border-border/50 px-3 py-2 text-sm"
            >
              <div className="min-w-0 flex-1 grid gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {icon}
                  <span className="font-medium">{k.metricName}</span>
                  <span className="text-muted-foreground">{money(k.metricValue)}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {projectTitle(projects, k.projectId)}
                  {k.generatedAt ? ` · ${new Date(k.generatedAt).toLocaleDateString()}` : ""}
                </p>
                <div className="flex flex-wrap gap-1 items-center">{renderExtra(k)}</div>
              </div>
              {canEdit ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0 h-8 w-8 text-muted-foreground hover:text-destructive"
                  disabled={saving}
                  onClick={() => onDelete(k.id)}
                  aria-label="Remove"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
