import { useState } from "react";
import { format } from "date-fns";
import { Plus, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { api, type MarketingHub } from "@/lib/api";
import { useMarketingHub } from "@/modules/design/useMarketingHub";
import { campaignFinancialFromHub } from "./campaignFinancial";
import { cn } from "@/lib/utils";

const CAMPAIGN_TYPES = [
  "social_media",
  "flyer",
  "branding",
  "product_launch",
  "influencer",
  "event_promotion",
  "advertisement",
  "partnership",
];

const ROLE_LABELS: Record<string, string> = {
  teacher: "Social Media Manager",
  member: "Graphic Designer",
  manager: "Project Manager",
  student: "Marketing Manager",
  owner: "Administrator",
  admin: "Administrator",
  viewer: "Client",
};

function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{subtitle}</p>
    </div>
  );
}

type DeptBudgetRow = {
  departmentKey: string;
  label: string;
  allocatedAmount: number;
  spentAmount: number;
  spentTracking?: string;
};

function campaignDeptRows(hub: MarketingHub, campaignId: string): DeptBudgetRow[] {
  const existingByKey = Object.fromEntries(
    hub.departmentBudgets
      .filter((d) => d.campaignId === campaignId)
      .map((d) => [d.departmentKey, d]),
  );
  return hub.departmentKeys.map((k) => {
    const ex = existingByKey[k.key];
    return {
      departmentKey: k.key,
      label: ex?.label ?? k.label,
      allocatedAmount: ex?.allocatedAmount ?? 0,
      spentAmount: ex?.spentAmount ?? 0,
      spentTracking: ex?.spentTracking,
    };
  });
}

export function MkCampaigns({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh } = useMarketingHub(workspaceId);
  const [showForm, setShowForm] = useState(false);
  const [editCampaignId, setEditCampaignId] = useState<string | null>(null);
  const [deptRows, setDeptRows] = useState<DeptBudgetRow[]>([]);
  const [form, setForm] = useState({
    name: "",
    description: "",
    campaignType: "social_media",
    objectives: "",
    targetAudience: "",
    budget: "",
    estimatedRoi: "",
    projectId: "",
    platforms: "Instagram,TikTok",
  });

  function openBudgetEdit(campaignId: string) {
    setEditCampaignId(campaignId);
    setDeptRows(campaignDeptRows(hub, campaignId));
  }

  async function saveCampaignBudget(campaignId: string) {
    if (!workspaceId) return;
    const campaign = hub.campaigns.find((c) => c.id === campaignId);
    const totalAlloc = deptRows.reduce((s, r) => s + r.allocatedAmount, 0);
    if (
      campaign &&
      (campaign.totalBudget ?? campaign.budget ?? 0) > 0 &&
      totalAlloc > (campaign.totalBudget ?? campaign.budget ?? 0)
    ) {
      alert("Les allocations dépassent le budget total de la campagne.");
      return;
    }
    await api.marketingManager.setDepartmentBudgets(
      workspaceId,
      campaignId,
      deptRows.map((r) => ({
        departmentKey: r.departmentKey,
        label: r.label,
        allocatedAmount: r.allocatedAmount,
        spentAmount: r.spentAmount,
      })),
    );
    if (campaign) {
      await api.marketingManager.updateCampaignBudget(workspaceId, campaignId, {
        budget: campaign.totalBudget ?? campaign.budget,
      });
    }
    setEditCampaignId(null);
    await refresh();
  }

  async function create() {
    if (!workspaceId || !form.name.trim()) return;
    const deptKeys = hub.departmentKeys;
    const total = Number(form.budget) || 0;
    const smShare = Math.round(total * 0.33);
    await api.marketingManager.createCampaign(workspaceId, {
      name: form.name,
      description: form.description,
      campaignType: form.campaignType,
      objectives: form.objectives,
      targetAudience: form.targetAudience,
      budget: total,
      estimatedRoi: Number(form.estimatedRoi) || 0,
      projectId: form.projectId || undefined,
      platforms: form.platforms
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean),
      status: "active",
      departmentAllocations: deptKeys.slice(0, 5).map((d, i) => {
        const amounts = [
          smShare,
          Math.round(total * 0.13),
          Math.round(total * 0.27),
          Math.round(total * 0.2),
          Math.round(total * 0.07),
        ];
        return { departmentKey: d.key, allocatedAmount: amounts[i] ?? 0 };
      }),
      strategy: {
        communicationStrategy: form.objectives,
        launchStrategy: "Define phases in Strategy & Planning",
      },
    });
    setShowForm(false);
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          title="Campaign Management Center"
          subtitle="Budget total, allocations et montants dépensés — synchronisés avec Budget Management"
        />
        <Button
          size="sm"
          onClick={() => setShowForm(true)}
          style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
        >
          <Plus className="mr-2 h-4 w-4" /> New campaign
        </Button>
      </div>

      {showForm && (
        <Panel title="Create campaign">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              className="sm:col-span-2"
              placeholder="Campaign title"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <textarea
              className="sm:col-span-2 flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={form.campaignType}
              onChange={(e) => setForm({ ...form, campaignType: e.target.value })}
            >
              {CAMPAIGN_TYPES.map((t) => (
                <option key={t} value={t}>
                  {hub.campaignTypeLabels[t] ?? t}
                </option>
              ))}
            </select>
            <Input
              type="number"
              placeholder="Total budget ($)"
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: e.target.value })}
            />
            <Input
              className="sm:col-span-2"
              placeholder="Objectives"
              value={form.objectives}
              onChange={(e) => setForm({ ...form, objectives: e.target.value })}
            />
            <Input
              className="sm:col-span-2"
              placeholder="Target audience"
              value={form.targetAudience}
              onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
            />
            <Input
              className="sm:col-span-2"
              placeholder="Platforms (comma-separated)"
              value={form.platforms}
              onChange={(e) => setForm({ ...form, platforms: e.target.value })}
            />
            <Input
              type="number"
              step="0.1"
              placeholder="KPI / ROI cible (ex. 2.5)"
              value={form.estimatedRoi}
              onChange={(e) => setForm({ ...form, estimatedRoi: e.target.value })}
            />
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={form.projectId}
              onChange={(e) => setForm({ ...form, projectId: e.target.value })}
            >
              <option value="">Projet lié</option>
              {(hub.projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.clientName ? ` · ${p.clientName}` : ""}
                </option>
              ))}
            </select>
            <Button className="sm:col-span-2" onClick={() => void create()}>
              Create campaign
            </Button>
          </div>
        </Panel>
      )}

      <div className="grid gap-4">
        {hub.campaigns.map((c) => {
          const cf = campaignFinancialFromHub(hub, c.id);
          const totalSpent = cf?.totalSpent ?? 0;
          const totalAlloc = cf?.totalAllocated ?? 0;
          const isEditing = editCampaignId === c.id;

          return (
            <div key={c.id} className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{c.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                    {c.description || c.objectives}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge variant="outline" className="capitalize">
                      {c.status}
                    </Badge>
                    <Badge variant="secondary" className="capitalize">
                      {(c as { campaignType?: string }).campaignType?.replace(/_/g, " ") ??
                        "campaign"}
                    </Badge>
                    {(c.platforms ?? []).map((p) => (
                      <Badge key={p} variant="outline">
                        {p}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold">
                    Budget ${(c.totalBudget ?? c.budget ?? 0).toLocaleString()}
                  </p>
                  <p className="text-muted-foreground">
                    Dépensé{" "}
                    <span className="font-medium text-foreground">
                      ${totalSpent.toLocaleString()}
                    </span>
                    {totalAlloc > 0 && ` / ${totalAlloc.toLocaleString()} alloc.`}
                  </p>
                  <p className="text-muted-foreground">
                    ROI: {(c as { estimatedRoi?: number }).estimatedRoi ?? c.roi ?? "—"}x
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => (isEditing ? setEditCampaignId(null) : openBudgetEdit(c.id))}
                  >
                    {isEditing ? "Fermer" : "Budget & dépenses"}
                  </Button>
                </div>
              </div>

              {isEditing && (
                <div className="mt-4 border-t border-border pt-4">
                  <p className="text-xs text-muted-foreground mb-3">
                    Saisissez le montant <strong>dépensé à ce jour</strong> par département. Ces
                    valeurs apparaissent dans Budget Management. Le Social Media peut aussi
                    alimenter « Spent » via ses dépenses (sync) sauf si vous saisissez manuellement
                    ici.
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs uppercase text-muted-foreground border-b border-border">
                          <th className="pb-2 pr-3">Département</th>
                          <th className="pb-2 pr-3 text-right">Alloué ($)</th>
                          <th className="pb-2 pr-3 text-right">Dépensé ($)</th>
                          <th className="pb-2 text-right">Restant</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deptRows.map((row, idx) => {
                          const remaining = row.allocatedAmount - row.spentAmount;
                          return (
                            <tr key={row.departmentKey} className="border-b border-border/60">
                              <td className="py-2 pr-3 font-medium">{row.label}</td>
                              <td className="py-2 pr-3">
                                <Input
                                  type="number"
                                  min={0}
                                  className="h-8 text-right"
                                  value={row.allocatedAmount || ""}
                                  onChange={(e) => {
                                    const next = [...deptRows];
                                    next[idx] = {
                                      ...row,
                                      allocatedAmount: Number(e.target.value) || 0,
                                    };
                                    setDeptRows(next);
                                  }}
                                />
                              </td>
                              <td className="py-2 pr-3">
                                <Input
                                  type="number"
                                  min={0}
                                  className="h-8 text-right"
                                  value={row.spentAmount || ""}
                                  onChange={(e) => {
                                    const next = [...deptRows];
                                    next[idx] = {
                                      ...row,
                                      spentAmount: Number(e.target.value) || 0,
                                    };
                                    setDeptRows(next);
                                  }}
                                />
                              </td>
                              <td
                                className={cn(
                                  "py-2 text-right tabular-nums",
                                  remaining < 0 && "text-red-600",
                                )}
                              >
                                ${remaining.toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                      Total dépensé campagne :{" "}
                      <strong>
                        ${deptRows.reduce((s, r) => s + r.spentAmount, 0).toLocaleString()}
                      </strong>
                    </p>
                    <Button
                      size="sm"
                      onClick={() => void saveCampaignBudget(c.id)}
                      style={{
                        background: "var(--sector-primary)",
                        color: "var(--sector-primary-fg)",
                      }}
                    >
                      Enregistrer → sync Budget Management
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MkStrategy({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh } = useMarketingHub(workspaceId);
  const campaign = hub.campaigns[0];
  const strategy = hub.strategies.find((s) => s.campaignId === campaign?.id);
  const [notes, setNotes] = useState(strategy?.communicationStrategy ?? "");

  async function save() {
    if (!workspaceId || !campaign) return;
    await api.marketingManager.upsertStrategy(workspaceId, campaign.id, {
      communicationStrategy: notes,
      audienceTargeting: strategy?.audienceTargeting ?? "",
      launchStrategy: strategy?.launchStrategy ?? "",
      contentDirection: strategy?.contentDirection ?? "",
      promotionStrategy: strategy?.promotionStrategy ?? "",
      milestones: strategy?.milestones ?? [],
    });
    await refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Strategy & Planning"
        subtitle="Define communication, launch, and promotion strategy"
      />
      <Panel title="Campaign strategy" subtitle={campaign?.name ?? "Select a campaign"}>
        <select
          className="mt-2 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          defaultValue={campaign?.id}
        >
          {hub.campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <textarea
          className="mt-3 flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          placeholder="Communication strategy"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <Button className="mt-3" onClick={() => void save()}>
          Save strategy
        </Button>
      </Panel>
      {strategy?.milestones?.length ? (
        <Panel title="Milestones">
          {strategy.milestones.map((m, i) => (
            <div
              key={i}
              className="flex justify-between border-b border-border/60 py-2 text-sm last:border-0"
            >
              <span>{m.title}</span>
              <Badge variant="outline" className="capitalize">
                {m.status ?? "planned"}
              </Badge>
            </div>
          ))}
        </Panel>
      ) : null}
    </div>
  );
}

export function MkBudget({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh } = useMarketingHub(workspaceId);
  const campaign = hub.campaigns[0];
  const depts = hub.departmentBudgets.filter((d) => d.campaignId === campaign?.id);

  async function reviewRequest(id: string, status: string, approvedAmount?: number) {
    if (!workspaceId) return;
    await api.marketingManager.reviewBudgetRequest(workspaceId, id, { status, approvedAmount });
    await refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budget Management"
        subtitle="Own strategic budgets and allocate to departments"
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground uppercase">Total budget</p>
          <p className="text-2xl font-semibold">${hub.stats.totalBudget.toLocaleString()}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground uppercase">Allocated</p>
          <p className="text-2xl font-semibold">${hub.stats.totalAllocated.toLocaleString()}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground uppercase">Open requests</p>
          <p className="text-2xl font-semibold">{hub.stats.openBudgetRequests}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground uppercase">Usage</p>
          <p className="text-2xl font-semibold">{hub.stats.budgetUsedPct}%</p>
        </div>
      </div>

      <Panel
        title={campaign ? `${campaign.name} — department allocations` : "Department allocations"}
        subtitle="Synced to Social Media & other dashboards"
      >
        {depts.length ? (
          depts.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between border-b border-border/60 py-3 text-sm last:border-0"
            >
              <span className="font-medium">{d.label}</span>
              <div className="text-right">
                <p>${d.allocatedAmount.toLocaleString()} allocated</p>
                <p className="text-xs text-muted-foreground">
                  ${(d.spentAmount ?? 0).toLocaleString()} spent
                </p>
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">
            Create a campaign with department allocations.
          </p>
        )}
      </Panel>

      <Panel title="Budget requests from Social Media">
        {(hub.budget?.budgetRequests ?? [])
          .filter((r) => r.status === "pending")
          .map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 py-3 last:border-0 text-sm"
            >
              <div>
                <p className="font-medium">
                  ${r.requestedAmount.toLocaleString()} — {r.reason}
                </p>
                <p className="text-xs text-muted-foreground capitalize">{r.urgency} urgency</p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void reviewRequest(r.id, "approved", r.requestedAmount)}
                >
                  <Check className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void reviewRequest(r.id, "rejected")}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        {!hub.budget?.budgetRequests?.filter((r) => r.status === "pending").length && (
          <p className="text-sm text-muted-foreground">No pending requests.</p>
        )}
      </Panel>
    </div>
  );
}

export function MkCalendar({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh } = useMarketingHub(workspaceId);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [type, setType] = useState("launch");

  async function addEvent() {
    if (!workspaceId || !title.trim() || !date) return;
    const start = new Date(date);
    await api.marketingManager.createCalendarEvent(workspaceId, {
      title,
      eventType: type,
      startAt: start.toISOString(),
      endAt: new Date(start.getTime() + 3600000).toISOString(),
      campaignId: hub.campaigns[0]?.id,
    });
    setTitle("");
    await refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar & Events"
        subtitle="Master marketing calendar — launches, meetings, deadlines"
      />
      <Panel title="Add event">
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            placeholder="Event title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
          <select
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {[
              "launch",
              "meeting",
              "deadline",
              "ad_launch",
              "content_deadline",
              "event",
              "presentation",
              "partnership",
            ].map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <Button className="sm:col-span-3" onClick={() => void addEvent()}>
            Add to calendar
          </Button>
        </div>
      </Panel>
      <Panel title="Upcoming">
        {hub.events.map((e) => (
          <div
            key={e.id}
            className="flex justify-between border-b border-border/60 py-2 text-sm last:border-0"
          >
            <div>
              <p className="font-medium">{e.title}</p>
              <Badge variant="outline" className="mt-1 capitalize text-xs">
                {e.eventType?.replace(/_/g, " ")}
              </Badge>
            </div>
            <span className="text-muted-foreground">
              {format(new Date(e.startAt), "MMM d, yyyy HH:mm")}
            </span>
          </div>
        ))}
      </Panel>
    </div>
  );
}

const REPORT_TYPES = [
  { kind: "campaign", label: "Campaign report" },
  { kind: "financial", label: "Financial report" },
  { kind: "roi", label: "ROI analysis" },
  { kind: "performance", label: "Marketing analysis" },
  { kind: "social_performance", label: "Social media performance" },
  { kind: "branding", label: "Branding report" },
];

export function MkReports({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh } = useMarketingHub(workspaceId);
  const [filterCampaign, setFilterCampaign] = useState("");
  const [filterKind, setFilterKind] = useState("");
  const [preview, setPreview] = useState<(typeof hub.reports)[0] | null>(null);

  const filtered = hub.reports.filter((r) => {
    if (filterCampaign && r.campaignId !== filterCampaign) return false;
    if (filterKind && r.kind !== filterKind) return false;
    return true;
  });

  async function generate(kind: string) {
    if (!workspaceId) return;
    const { report } = await api.marketingManager.generateReport(workspaceId, {
      kind,
      campaignId: filterCampaign || hub.campaigns[0]?.id,
      title: undefined,
    });
    setPreview(report);
    await refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports Center"
        subtitle="Auto-generated intelligence from campaigns, budgets, analytics, and spending"
      />

      <Panel title="Generate report" subtitle="Built from live workspace data">
        <div className="flex flex-wrap gap-2 mb-4">
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={filterCampaign}
            onChange={(e) => setFilterCampaign(e.target.value)}
          >
            <option value="">All campaigns</option>
            {hub.campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {REPORT_TYPES.map((t) => (
            <Button key={t.kind} size="sm" variant="outline" onClick={() => void generate(t.kind)}>
              {t.label}
            </Button>
          ))}
        </div>
      </Panel>

      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-sm text-muted-foreground">Filter:</span>
        <select
          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
          value={filterKind}
          onChange={(e) => setFilterKind(e.target.value)}
        >
          <option value="">All types</option>
          {REPORT_TYPES.map((t) => (
            <option key={t.kind} value={t.kind}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {filtered.map((r) => (
          <div key={r.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium">{r.title}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {r.kind?.replace(/_/g, " ")}
                </p>
                {r.source === "auto" && (
                  <Badge variant="secondary" className="mt-1 text-[10px]">
                    Auto-generated
                  </Badge>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="text-xs"
                  onClick={() => setPreview(r)}
                >
                  Preview
                </Button>
                <Button
                  size="sm"
                  className="text-xs"
                  style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
                  onClick={() =>
                    void import("./reportPrint").then((m) => m.openReportPdfPreview(r))
                  }
                >
                  PDF
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {preview && (
        <Panel title="Report preview" subtitle={preview.title}>
          <div className="prose prose-sm dark:prose-invert max-w-none text-sm space-y-4">
            {preview.sections && typeof preview.sections === "object" ? (
              Object.entries(
                preview.sections as Record<string, { title?: string; body?: string }>,
              ).map(([k, sec]) => (
                <div key={k}>
                  <h4 className="font-semibold">{sec.title ?? k}</h4>
                  {sec.body && <p className="text-muted-foreground">{sec.body}</p>}
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">
                {preview.description ?? "No preview content."}
              </p>
            )}
          </div>
          <Button
            className="mt-4"
            onClick={() => import("./reportPrint").then((m) => m.openReportPdfPreview(preview))}
          >
            Download PDF
          </Button>
        </Panel>
      )}
    </div>
  );
}

export function MkTeam({ workspaceId }: { workspaceId?: string }) {
  const { hub } = useMarketingHub(workspaceId);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Team Coordination"
        subtitle="Assign responsibilities and monitor execution"
      />
      <Panel title="Marketing team">
        {hub.team.map((m) => (
          <div
            key={m.userId}
            className="flex items-center justify-between border-b border-border/60 py-3 text-sm last:border-0"
          >
            <div>
              <p className="font-medium">{m.name}</p>
              <p className="text-xs text-muted-foreground">{m.email}</p>
            </div>
            <Badge variant="secondary">{ROLE_LABELS[m.role] ?? m.role}</Badge>
          </div>
        ))}
      </Panel>
      <Panel title="Campaign execution signals">
        <p className="text-sm text-muted-foreground">
          {hub.creativeRequests.length} creative requests · {hub.posts.length} scheduled posts ·
          syncs with SM & Designer dashboards
        </p>
      </Panel>
    </div>
  );
}

export function MkCreative({ workspaceId }: { workspaceId?: string }) {
  const { hub } = useMarketingHub(workspaceId);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Creative & Branding Supervision"
        subtitle="Review assets, revisions, and brand consistency"
      />
      <Panel title="Creative requests">
        {hub.creativeRequests.length ? (
          hub.creativeRequests.map((cr) => (
            <div
              key={cr.id}
              className="flex justify-between border-b border-border/60 py-2 text-sm last:border-0"
            >
              <span>{cr.title}</span>
              <Badge variant="outline" className="capitalize">
                {cr.status}
              </Badge>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">No open creative requests.</p>
        )}
      </Panel>
      <Panel title="Revisions & assets">
        {hub.revisions.map((r) => (
          <div
            key={r.id}
            className="flex justify-between border-b border-border/60 py-2 text-sm last:border-0"
          >
            <span>{r.title}</span>
            <Badge variant="outline">{r.status}</Badge>
          </div>
        ))}
        {hub.assets.map((a) => (
          <div
            key={a.id}
            className="flex justify-between border-b border-border/60 py-2 text-sm last:border-0"
          >
            <span>{a.name}</span>
            <span className="text-muted-foreground">{a.kind}</span>
          </div>
        ))}
      </Panel>
    </div>
  );
}

export function MkAnalytics({ hub, isOffline }: { hub: MarketingHub; isOffline?: boolean }) {
  const roiData =
    hub.roiChartData ?? hub.chartData.map((d) => ({ label: d.label, value: d.value }));
  const budgetData =
    hub.budgetChartData ??
    hub.campaigns.map((c) => ({
      label: c.name?.slice(0, 12) ?? "",
      value: c.totalBudget ?? c.budget ?? 0,
      secondary:
        hub.financial?.campaigns.find((fc) => fc.campaignId === c.id)?.totalSpent ??
        c.socialMediaSpent ??
        0,
    }));
  const deptChart =
    hub.financial?.departmentSpendingChart ??
    hub.departmentBudgets.slice(0, 7).map((d) => ({
      label: d.label.slice(0, 10),
      value: d.spentAmount ?? 0,
      secondary: d.allocatedAmount,
    }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marketing Analytics"
        subtitle="Calculé depuis MongoDB : ROI campagne, budget total, dépenses par département"
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="ROI par campagne"
          subtitle="Source : champ roi / estimatedRoi sur DesignCampaign"
        >
          <AnalyticsChart title="" subtitle="" data={roiData} primaryLabel="ROI (x)" />
        </Panel>
        <Panel
          title="Budget vs dépensé"
          subtitle="Rose = budget total · Violet = total dépensé (tous départements)"
        >
          <AnalyticsChart
            title=""
            subtitle=""
            data={budgetData}
            primaryLabel="Budget ($)"
            secondaryLabel="Spent ($)"
          />
        </Panel>
      </div>
      <Panel
        title="Dépenses par département"
        subtitle="Source : DesignCampaignDepartmentBudget après sync DesignSpendingRecord"
      >
        <AnalyticsChart
          title=""
          subtitle=""
          data={deptChart}
          primaryLabel="Spent ($)"
          secondaryLabel="Allocated ($)"
        />
      </Panel>
      <Panel
        title="Détail campagnes"
        subtitle={
          isOffline
            ? "Données démo"
            : "socialMediaSpent = sync SM · total départements = financial.campaigns"
        }
      >
        {hub.campaigns.map((c) => {
          const fin = hub.financial?.campaigns.find((fc) => fc.campaignId === c.id);
          return (
            <div
              key={c.id}
              className="flex justify-between border-b border-border/60 py-2 text-sm last:border-0"
            >
              <span>{c.name}</span>
              <span className="font-medium text-right">
                ROI {c.estimatedRoi ?? c.roi ?? 0}x
                <br />
                <span className="text-xs text-muted-foreground font-normal">
                  ${(fin?.totalSpent ?? c.socialMediaSpent ?? 0).toLocaleString()} spent · budget $
                  {(c.totalBudget ?? c.budget ?? 0).toLocaleString()}
                </span>
              </span>
            </div>
          );
        })}
      </Panel>
    </div>
  );
}

export function MkApprovals({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh } = useMarketingHub(workspaceId);
  const campaign = hub.campaigns[0];
  const launchSteps = ["strategy", "budget", "creative", "launch"];
  const stepStatus = (type: string) =>
    hub.approvals.find((a) => a.subjectType === type && a.campaignId === campaign?.id)?.status ??
    "missing";

  async function startLaunchWorkflow() {
    if (!workspaceId || !campaign) return;
    await api.marketingManager.startLaunchWorkflow(workspaceId, campaign.id, {
      campaignName: campaign.name,
      description: "Pre-launch validation: strategy, budget, assets, go-live",
    });
    await refresh();
  }

  async function review(id: string, status: string) {
    if (!workspaceId) return;
    await api.marketingManager.reviewApproval(workspaceId, id, { status, reviewNote: "" });
    await refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Approvals & Validation"
        subtitle="Launch workflow — validate strategy, budget, assets before go-live"
      />

      {campaign && (
        <Panel
          title={`Launch workflow — ${campaign.name}`}
          subtitle="Marketing Manager validates each gate"
        >
          <div className="grid gap-2 sm:grid-cols-4 mb-4">
            {launchSteps.map((step) => {
              const st = stepStatus(step);
              return (
                <div key={step} className="rounded-lg border border-border p-3 text-center text-sm">
                  <p className="font-medium capitalize">{step}</p>
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-1 capitalize text-xs",
                      st === "approved" && "text-emerald-600",
                      st === "pending" && "text-amber-600",
                    )}
                  >
                    {st === "missing" ? "Not started" : st}
                  </Badge>
                </div>
              );
            })}
          </div>
          <Button
            size="sm"
            onClick={() => void startLaunchWorkflow()}
            style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
          >
            Start launch approval workflow
          </Button>
        </Panel>
      )}

      {hub.approvals.map((a) => (
        <div
          key={a.id}
          className={cn(
            "rounded-xl border bg-card p-4",
            a.status === "pending" ? "border-amber-500/30" : "border-border",
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-medium">{a.title}</p>
              <p className="text-sm text-muted-foreground">{a.description}</p>
              <div className="mt-2 flex gap-2">
                <Badge variant="outline" className="capitalize">
                  {a.subjectType}
                </Badge>
                <Badge className="capitalize">{a.status}</Badge>
              </div>
            </div>
            {a.status === "pending" && (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void review(a.id, "approved")}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" onClick={() => void review(a.id, "rejected")}>
                  Reject
                </Button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function MkResources({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh } = useMarketingHub(workspaceId);
  const [name, setName] = useState("");

  async function add() {
    if (!workspaceId || !name.trim()) return;
    await api.marketingManager.createResource(workspaceId, { name, kind: "brand_guide" });
    setName("");
    await refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resources & Documents"
        subtitle="Brand guides, media kits, strategy documents"
      />
      <Panel title="Add resource">
        <div className="flex gap-2">
          <Input
            placeholder="Resource name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button onClick={() => void add()}>Add</Button>
        </div>
      </Panel>
      <div className="grid gap-3 sm:grid-cols-2">
        {hub.resources.map((r) => (
          <div key={r.id} className="rounded-xl border border-border bg-card p-4">
            <p className="font-medium">{r.name}</p>
            <p className="text-xs text-muted-foreground capitalize">{r.kind?.replace(/_/g, " ")}</p>
            {r.description && <p className="mt-2 text-sm text-muted-foreground">{r.description}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function MkNotifications({
  hub,
  workspaceId,
  onRefresh,
}: {
  hub: MarketingHub;
  workspaceId?: string;
  onRefresh?: () => void;
}) {
  async function markRead(id: string) {
    if (!workspaceId) return;
    await api.design.markNotificationRead(workspaceId, id);
    onRefresh?.();
  }

  async function markAllRead() {
    if (!workspaceId) return;
    const unread = hub.notifications.filter((n) => !n.readAt).map((n) => n.id);
    await Promise.all(unread.map((id) => api.design.markNotificationRead(workspaceId, id)));
    onRefresh?.();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Notifications" subtitle="Budget, campaigns, deadlines, and approvals" />
        {workspaceId && hub.notifications.some((n) => !n.readAt) && (
          <Button variant="outline" size="sm" onClick={() => void markAllRead()}>
            Tout marquer lu
          </Button>
        )}
      </div>
      <Panel title="Recent">
        {hub.notifications.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => !n.readAt && void markRead(n.id)}
            className={cn(
              "w-full border-b border-border/60 py-3 text-left last:border-0",
              !n.readAt && "bg-muted/30 -mx-4 px-4 rounded-lg",
            )}
          >
            <p className="text-sm font-medium">{n.title}</p>
            <p className="text-xs text-muted-foreground">{n.body}</p>
          </button>
        ))}
        {!hub.notifications.length && (
          <p className="text-sm text-muted-foreground">No notifications.</p>
        )}
      </Panel>
    </div>
  );
}
