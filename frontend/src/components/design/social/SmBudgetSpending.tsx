import { useMemo, useState } from "react";
import { AlertTriangle, DollarSign, PieChart, Send, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import {
  api,
  type BudgetOverview,
  type DesignCampaign,
  type PlatformBudgetAllocation,
} from "@/lib/api";
import { useSocialMediaHub } from "@/modules/design/useSocialMediaHub";
import { cn } from "@/lib/utils";

export function SmBudgetSpending({ workspaceId }: { workspaceId?: string }) {
  const { hub, isOffline, refresh } = useSocialMediaHub(workspaceId);
  const budget: BudgetOverview = hub.budget ?? {
    summary: {
      totalAllocated: hub.stats.socialMediaAllocated ?? hub.stats.adBudgetTotal ?? 0,
      totalSpent: hub.stats.adSpent ?? 0,
      totalRemaining: hub.stats.socialMediaRemaining ?? 0,
      pendingExpenses: 0,
      approvedSpending: hub.stats.adSpent ?? 0,
      openRequests: 0,
    },
    campaigns: hub.campaigns,
    platformAllocations: [],
    promotions: [],
    spendingRecords: [],
    budgetRequests: [],
    spendingByPlatform: [],
    platformKeys: [],
  };

  const [selectedCampaignId, setSelectedCampaignId] = useState(budget.campaigns[0]?.id ?? "");
  const campaign = budget.campaigns.find((c) => c.id === selectedCampaignId) ?? budget.campaigns[0];

  const [allocForm, setAllocForm] = useState({
    platformKey: "instagram_reels",
    label: "Instagram Reels",
    allocatedAmount: "",
    estimatedPerformance: "",
  });

  const [requestForm, setRequestForm] = useState({
    requestedAmount: "",
    reason: "",
    urgency: "medium",
    expectedOutcome: "",
  });

  const campaignAllocs = useMemo(
    () => budget.platformAllocations.filter((a) => a.campaignId === campaign?.id),
    [budget.platformAllocations, campaign?.id],
  );

  const platformChart = campaignAllocs.map((a) => ({
    label: a.label,
    value: a.allocatedAmount,
  }));

  const spendChart = budget.spendingByPlatform.map((p) => ({
    label: p.platform,
    value: p.amount,
  }));

  async function saveAllocation() {
    if (!workspaceId || isOffline || !campaign) return;
    await api.socialManager.upsertPlatformAllocation(workspaceId, {
      campaignId: campaign.id,
      platformKey: allocForm.platformKey,
      label: allocForm.label,
      allocatedAmount: Number(allocForm.allocatedAmount) || 0,
      estimatedPerformance: allocForm.estimatedPerformance,
      status: "active",
    });
    setAllocForm({
      platformKey: "instagram_reels",
      label: "Instagram Reels",
      allocatedAmount: "",
      estimatedPerformance: "",
    });
    void refresh();
  }

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || isOffline || !campaign) return;
    await api.socialManager.createBudgetRequest(workspaceId, {
      campaignId: campaign.id,
      requestedAmount: Number(requestForm.requestedAmount),
      reason: requestForm.reason,
      urgency: requestForm.urgency,
      expectedOutcome: requestForm.expectedOutcome,
    });
    setRequestForm({ requestedAmount: "", reason: "", urgency: "medium", expectedOutcome: "" });
    void refresh();
  }

  const allocated = campaign?.socialMediaAllocated ?? budget.summary.totalAllocated;
  const spent = campaign?.socialMediaSpent ?? budget.summary.totalSpent;
  const remaining = campaign?.socialMediaRemaining ?? budget.summary.totalRemaining;
  const usedPct = allocated ? Math.min(100, Math.round((spent / allocated) * 100)) : 0;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Operational finance
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Budget & spending management</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          You manage <strong>operational spending</strong> from the budget allocated by Marketing.
          You cannot change the total campaign budget.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--sector-primary)]/30 bg-[var(--sector-glow)]/40 p-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Available social media budget
        </p>
        <p className="mt-1 text-4xl font-bold tabular-nums">${allocated.toLocaleString()}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Allocated by Marketing · ${remaining.toLocaleString()} remaining after spend
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Total allocated"
          value={`$${allocated.toLocaleString()}`}
          icon={DollarSign}
        />
        <StatCard
          label="Remaining"
          value={`$${remaining.toLocaleString()}`}
          icon={TrendingUp}
          accent={remaining < allocated * 0.15}
        />
        <StatCard label="Used" value={`$${spent.toLocaleString()}`} icon={PieChart} />
        <StatCard
          label="Pending expenses"
          value={`$${budget.summary.pendingExpenses.toLocaleString()}`}
          icon={Send}
        />
        <StatCard
          label="Open requests"
          value={String(budget.summary.openRequests)}
          icon={AlertTriangle}
        />
      </div>

      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div
          className="h-2 rounded-full bg-[var(--sector-primary)] transition-all"
          style={{ width: `${usedPct}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground">{usedPct}% of allocated social budget spent</p>

      {budget.campaigns.length > 1 && (
        <select
          className="h-10 rounded-md border border-input px-3 text-sm"
          value={selectedCampaignId}
          onChange={(e) => setSelectedCampaignId(e.target.value)}
        >
          {budget.campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}

      {campaign && <CampaignBudgetCard campaign={campaign} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Platform budget distribution"
          subtitle="Distribute operational budget across channels"
        >
          {!isOffline && (
            <div className="mb-4 grid gap-2 sm:grid-cols-2">
              <select
                className="h-10 rounded-md border border-input px-2 text-sm"
                value={allocForm.platformKey}
                onChange={(e) => {
                  const key = e.target.value;
                  const label = budget.platformKeys.find((p) => p.key === key)?.label ?? key;
                  setAllocForm((f) => ({ ...f, platformKey: key, label }));
                }}
              >
                {(budget.platformKeys.length
                  ? budget.platformKeys
                  : [{ key: "instagram_reels", label: "Instagram Reels" }]
                ).map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
              <Input
                type="number"
                placeholder="Amount ($)"
                value={allocForm.allocatedAmount}
                onChange={(e) => setAllocForm((f) => ({ ...f, allocatedAmount: e.target.value }))}
              />
              <Input
                className="sm:col-span-2"
                placeholder="Estimated performance (e.g. 15k reach)"
                value={allocForm.estimatedPerformance}
                onChange={(e) =>
                  setAllocForm((f) => ({ ...f, estimatedPerformance: e.target.value }))
                }
              />
              <Button className="sm:col-span-2" onClick={() => void saveAllocation()}>
                Add / update allocation
              </Button>
            </div>
          )}
          <div className="space-y-2">
            {campaignAllocs.map((a) => (
              <AllocationRow key={a.id} allocation={a} total={allocated} />
            ))}
            {!campaignAllocs.length && (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No platform allocations yet.
              </p>
            )}
          </div>
        </Panel>

        <Panel title="Spending analytics">
          {platformChart.length > 0 ? (
            <AnalyticsChart
              title="Allocated by platform"
              subtitle=""
              data={platformChart}
              primaryLabel="Allocated"
            />
          ) : null}
          {spendChart.length > 0 ? (
            <div className="mt-4">
              <AnalyticsChart
                title="Spend by platform"
                subtitle=""
                data={spendChart}
                primaryLabel="Spent"
              />
            </div>
          ) : null}
        </Panel>
      </div>

      <Panel title="Request additional budget" subtitle="Sent to Marketing Manager for approval">
        {!isOffline && campaign ? (
          <form onSubmit={(e) => void submitRequest(e)} className="grid gap-3 sm:grid-cols-2">
            <Input
              type="number"
              placeholder="Requested amount ($)"
              value={requestForm.requestedAmount}
              onChange={(e) => setRequestForm((f) => ({ ...f, requestedAmount: e.target.value }))}
              required
            />
            <select
              className="h-10 rounded-md border border-input px-2 text-sm"
              value={requestForm.urgency}
              onChange={(e) => setRequestForm((f) => ({ ...f, urgency: e.target.value }))}
            >
              <option value="low">Low urgency</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
            <textarea
              className="sm:col-span-2 min-h-[72px] rounded-md border border-input px-3 py-2 text-sm"
              placeholder="Reason (e.g. TikTok boost needed)"
              value={requestForm.reason}
              onChange={(e) => setRequestForm((f) => ({ ...f, reason: e.target.value }))}
              required
            />
            <Input
              className="sm:col-span-2"
              placeholder="Expected outcome"
              value={requestForm.expectedOutcome}
              onChange={(e) => setRequestForm((f) => ({ ...f, expectedOutcome: e.target.value }))}
            />
            <Button type="submit" className="sm:col-span-2">
              Submit request
            </Button>
          </form>
        ) : null}
        <div className="mt-4 space-y-2">
          {budget.budgetRequests.map((r) => (
            <div key={r.id} className="rounded-lg border border-border px-3 py-2 text-sm">
              <div className="flex justify-between">
                <span className="font-medium">${r.requestedAmount.toLocaleString()}</span>
                <Badge variant="secondary" className="capitalize">
                  {r.status}
                </Badge>
              </div>
              <p className="text-muted-foreground">{r.reason}</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  icon: typeof DollarSign;
  accent?: boolean;
}) {
  return (
    <div
      className={cn("rounded-xl border border-border bg-card p-4", accent && "border-amber-500/40")}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{label}</span>
        <Icon
          className={cn("h-4 w-4", accent ? "text-amber-600" : "text-[var(--sector-primary)]")}
        />
      </div>
      <p className="mt-2 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function CampaignBudgetCard({ campaign }: { campaign: DesignCampaign }) {
  const total = campaign.totalBudget ?? campaign.budget ?? 0;
  const sm = campaign.socialMediaAllocated ?? 0;
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="font-semibold">{campaign.name}</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-3 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">Total campaign budget (Marketing)</p>
          <p className="text-lg font-semibold">${total.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Allocated to social media</p>
          <p className="text-lg font-semibold text-[var(--sector-primary)]">
            ${sm.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Operational spend</p>
          <p className="text-lg font-semibold">
            ${(campaign.socialMediaSpent ?? 0).toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  );
}

function AllocationRow({
  allocation,
  total,
}: {
  allocation: PlatformBudgetAllocation;
  total: number;
}) {
  const pct = total ? Math.min(100, Math.round((allocation.allocatedAmount / total) * 100)) : 0;
  const spentPct = allocation.allocatedAmount
    ? Math.min(100, Math.round(((allocation.spentAmount ?? 0) / allocation.allocatedAmount) * 100))
    : 0;
  return (
    <div className="rounded-lg border border-border/80 px-3 py-2">
      <div className="flex justify-between text-sm">
        <span className="font-medium">{allocation.label}</span>
        <span>${allocation.allocatedAmount.toLocaleString()}</span>
      </div>
      {allocation.estimatedPerformance ? (
        <p className="text-xs text-muted-foreground">{allocation.estimatedPerformance}</p>
      ) : null}
      <div className="mt-2 h-1 rounded-full bg-muted">
        <div className="h-1 rounded-full bg-[var(--sector-primary)]" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground">
        {pct}% of SM budget · Spent ${(allocation.spentAmount ?? 0).toLocaleString()} ({spentPct}%)
      </p>
    </div>
  );
}
