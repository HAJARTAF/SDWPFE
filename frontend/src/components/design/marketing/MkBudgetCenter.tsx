import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { Check, X, TrendingUp, Wallet, PieChart, ArrowDownUp, Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { api } from "@/lib/api";
import { useMarketingHub } from "@/modules/design/useMarketingHub";
import { DataSourceBanner } from "./DataSourceBanner";
import { campaignFinancialFromHub, workspaceFinancialFromHub } from "./campaignFinancial";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  healthy: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  near_limit: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  over_budget: "bg-red-500/15 text-red-700 dark:text-red-400",
};

function StatusBadge({ status }: { status: string }) {
  const label =
    status === "near_limit" ? "Near Limit" : status === "over_budget" ? "Over Budget" : "Healthy";
  return (
    <Badge
      variant="outline"
      className={cn("capitalize border-0", STATUS_STYLES[status] ?? STATUS_STYLES.healthy)}
    >
      {label}
    </Badge>
  );
}

function BudgetWidget({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <Icon className="h-4 w-4 text-[var(--sector-primary)]" />
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

const ALL_CAMPAIGNS = "__all__";

export function MkBudgetCenter({
  workspaceId,
  sector = "design",
}: {
  workspaceId?: string;
  sector?: string;
}) {
  const { hub, refresh, isOffline, isLoading, isConnected, apiError } =
    useMarketingHub(workspaceId);
  const [selectedCampaignId, setSelectedCampaignId] = useState(
    hub.campaigns[0]?.id ?? ALL_CAMPAIGNS,
  );

  const view = useMemo(() => {
    if (selectedCampaignId === ALL_CAMPAIGNS) {
      return workspaceFinancialFromHub(hub);
    }
    return campaignFinancialFromHub(hub, selectedCampaignId) ?? workspaceFinancialFromHub(hub);
  }, [hub, selectedCampaignId]);

  const campaign = hub.campaigns.find((c) => c.id === selectedCampaignId);
  const table = view.departments;
  const sm = table.find((d) => d.departmentKey === "social_media");
  const chartData = table.map((d) => ({
    label: d.label.slice(0, 12),
    value: d.spent,
    secondary: d.allocated,
  }));

  const efficiency =
    view.totalSpent > 0 ? Math.round((view.roi / (view.totalSpent / 1000)) * 10) / 10 : 0;

  async function reviewRequest(id: string, status: string, approvedAmount?: number) {
    if (!workspaceId) return;
    await api.marketingManager.reviewBudgetRequest(workspaceId, id, { status, approvedAmount });
    await refresh();
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <DataSourceBanner
        workspaceId={workspaceId}
        isOffline={isOffline}
        isLoading={isLoading}
        isConnected={isConnected}
        apiError={apiError}
        hub={hub}
        onRetry={() => void refresh()}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Budget Management Center</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Tous les montants sont <strong>calculés</strong> à partir du{" "}
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "campaigns", ws: workspaceId }}
              className="text-[var(--sector-primary)] font-medium underline-offset-2 hover:underline"
            >
              Campaign Center
            </Link>{" "}
            (budget total, allocations et dépensés par département). Aucun chiffre aléatoire.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <Calculator className="h-4 w-4 shrink-0" />
          <span>Restant = Alloué − Dépensé · Non alloué = Budget − Alloué</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card/50 px-4 py-3">
        <label className="text-sm font-medium">Vue</label>
        <select
          className="h-9 min-w-[200px] rounded-md border border-input bg-background px-3 text-sm"
          value={selectedCampaignId}
          onChange={(e) => setSelectedCampaignId(e.target.value)}
        >
          <option value={ALL_CAMPAIGNS}>Toutes les campagnes (somme)</option>
          {hub.campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <span className="text-sm text-muted-foreground">
          {view.campaignName} · Budget{" "}
          <strong className="text-foreground">${view.totalBudget.toLocaleString()}</strong>
        </span>
      </div>

      <p className="text-xs text-muted-foreground -mt-3">
        Source : <code className="text-[11px]">DesignCampaign</code> +{" "}
        <code className="text-[11px]">DesignCampaignDepartmentBudget</code>
        {selectedCampaignId !== ALL_CAMPAIGNS &&
          " — lignes saisies dans Campaign Center → Budget & dépenses"}
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <BudgetWidget
          label="Total Budget"
          value={`$${view.totalBudget.toLocaleString()}`}
          icon={Wallet}
        />
        <BudgetWidget
          label="Allocated"
          value={`$${view.totalAllocated.toLocaleString()}`}
          hint="Σ départements (Campaign Center)"
          icon={PieChart}
        />
        <BudgetWidget
          label="Used"
          value={`$${view.totalSpent.toLocaleString()}`}
          hint={`${view.usedBudgetPct}% of allocated`}
          icon={ArrowDownUp}
        />
        <BudgetWidget
          label="Remaining"
          value={`$${view.totalRemaining.toLocaleString()}`}
          icon={Wallet}
        />
        <BudgetWidget
          label="Unallocated"
          value={`$${view.unallocated.toLocaleString()}`}
          hint="Budget − alloué"
          icon={PieChart}
        />
        <BudgetWidget
          label="Campaign ROI"
          value={`${Math.round(view.roi * 10) / 10}x`}
          icon={TrendingUp}
        />
        <BudgetWidget
          label="Efficiency"
          value={view.totalSpent > 0 ? String(efficiency) : "—"}
          hint="ROI per $1k spent"
          icon={TrendingUp}
        />
      </div>

      {sm && selectedCampaignId !== ALL_CAMPAIGNS && (
        <Panel
          title="Social Media — cette campagne"
          subtitle="Ligne « Social Media » du Campaign Center (+ sync SM si non saisi manuellement)"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground uppercase">Allocated</p>
              <p className="text-xl font-semibold">${sm.allocated.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase">Spent</p>
              <p className="text-xl font-semibold">${sm.spent.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase">Remaining</p>
              <p className="text-xl font-semibold text-[var(--sector-primary)]">
                ${sm.remaining.toLocaleString()}
              </p>
            </div>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                sm.status === "over_budget"
                  ? "bg-red-500"
                  : sm.status === "near_limit"
                    ? "bg-amber-500"
                    : "bg-[var(--sector-primary)]",
              )}
              style={{
                width: `${Math.min(100, sm.allocated > 0 ? (sm.spent / sm.allocated) * 100 : 0)}%`,
              }}
            />
          </div>
        </Panel>
      )}

      <Panel
        title="Department spending"
        subtitle={`${view.campaignName} — Allocated · Spent · Remaining calculés depuis Campaign Center`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="pb-3 pr-4 font-medium">Department</th>
                <th className="pb-3 pr-4 font-medium text-right">Allocated</th>
                <th className="pb-3 pr-4 font-medium text-right">Spent</th>
                <th className="pb-3 pr-4 font-medium text-right">Remaining</th>
                <th className="pb-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {table.map((row) => (
                <tr key={row.departmentKey} className="border-b border-border/60 last:border-0">
                  <td className="py-3 pr-4 font-medium">{row.label}</td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    ${row.allocated.toLocaleString()}
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    ${row.spent.toLocaleString()}
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    ${row.remaining.toLocaleString()}
                  </td>
                  <td className="py-3">
                    <StatusBadge status={row.status} />
                    {row.spentTracking === "manual" && (
                      <span className="ml-1 text-[10px] text-muted-foreground">(MG)</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            {table.length > 0 && (
              <tfoot>
                <tr className="font-semibold border-t border-border">
                  <td className="pt-3 pr-4">Total</td>
                  <td className="pt-3 pr-4 text-right tabular-nums">
                    ${view.totalAllocated.toLocaleString()}
                  </td>
                  <td className="pt-3 pr-4 text-right tabular-nums">
                    ${view.totalSpent.toLocaleString()}
                  </td>
                  <td className="pt-3 pr-4 text-right tabular-nums">
                    ${view.totalRemaining.toLocaleString()}
                  </td>
                  <td className="pt-3" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {!table.length && (
          <p className="text-sm text-muted-foreground">
            Aucune allocation pour cette vue. Définissez budget et dépenses dans{" "}
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "campaigns", ws: workspaceId }}
              className="text-[var(--sector-primary)] underline"
            >
              Campaign Center
            </Link>
            .
          </p>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Department spending chart" subtitle="Mêmes données que le tableau">
          <AnalyticsChart
            title=""
            subtitle=""
            data={chartData}
            primaryLabel="Spent ($)"
            secondaryLabel="Allocated ($)"
          />
        </Panel>
        <Panel
          title="Toutes les campagnes"
          subtitle="Chaque ligne = Σ départements saisis au Campaign Center"
        >
          {hub.campaigns.map((c) => {
            const cf = campaignFinancialFromHub(hub, c.id);
            if (!cf) return null;
            return (
              <div key={c.id} className="border-b border-border/60 py-3 last:border-0 text-sm">
                <div className="flex justify-between font-medium">
                  <span>{cf.campaignName}</span>
                  <span>{Math.round(cf.roi * 10) / 10}x ROI</span>
                </div>
                <div className="mt-1 flex justify-between text-muted-foreground text-xs">
                  <span>
                    ${cf.totalSpent.toLocaleString()} dépensé / $
                    {cf.totalAllocated.toLocaleString()} alloué
                  </span>
                  <span>${cf.totalRemaining.toLocaleString()} restant</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-[var(--sector-primary)]"
                    style={{
                      width: `${cf.totalAllocated > 0 ? Math.min(100, (cf.totalSpent / cf.totalAllocated) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </Panel>
      </div>

      <Panel title="Budget requests (Social Media)">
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

      {campaign && selectedCampaignId !== ALL_CAMPAIGNS && (
        <Panel title="Budget total campagne" subtitle="Modifiable ici ou dans Campaign Center">
          <div className="flex flex-wrap gap-2 items-end">
            <Input
              type="number"
              className="max-w-[200px]"
              placeholder="Total budget"
              defaultValue={campaign.totalBudget ?? campaign.budget}
              onBlur={async (e) => {
                const v = Number(e.target.value);
                if (!workspaceId || !v) return;
                await api.marketingManager.updateCampaignBudget(workspaceId, campaign.id, {
                  budget: v,
                });
                await refresh();
              }}
            />
            <Button variant="outline" size="sm" asChild>
              <Link
                to="/dashboard/$sector"
                params={{ sector }}
                search={{ view: "campaigns", ws: workspaceId }}
              >
                Modifier allocations & dépenses
              </Link>
            </Button>
          </div>
        </Panel>
      )}
    </div>
  );
}
