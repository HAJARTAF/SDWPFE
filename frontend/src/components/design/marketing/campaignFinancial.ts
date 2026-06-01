import type { MarketingHub, DepartmentFinancialRow } from "@/lib/api";

export type CampaignFinancialView = {
  campaignId: string;
  campaignName: string;
  totalBudget: number;
  totalAllocated: number;
  totalSpent: number;
  totalRemaining: number;
  unallocated: number;
  usedBudgetPct: number;
  roi: number;
  departments: DepartmentFinancialRow[];
};

export function departmentStatus(
  allocated: number,
  spent: number,
): DepartmentFinancialRow["status"] {
  if (spent > allocated) return "over_budget";
  if (allocated > 0 && spent >= allocated * 0.85) return "near_limit";
  return "healthy";
}

/** Calcule les finances d'une campagne depuis les mêmes données que Campaign Center (hub.departmentBudgets). */
export function campaignFinancialFromHub(
  hub: MarketingHub,
  campaignId: string,
): CampaignFinancialView | null {
  const campaign = hub.campaigns.find((c) => c.id === campaignId);
  if (!campaign) return null;

  const depts = hub.departmentBudgets.filter((d) => d.campaignId === campaignId);
  const departments: DepartmentFinancialRow[] = depts.map((d) => {
    const allocated = d.allocatedAmount ?? 0;
    const spent = d.spentAmount ?? 0;
    return {
      departmentKey: d.departmentKey,
      label: d.label,
      allocated,
      spent,
      remaining: allocated - spent,
      status: departmentStatus(allocated, spent),
      spentTracking: d.spentTracking,
    };
  });

  const totalBudget = campaign.totalBudget ?? campaign.budget ?? 0;
  const totalAllocated = departments.reduce((s, d) => s + d.allocated, 0);
  const totalSpent = departments.reduce((s, d) => s + d.spent, 0);

  return {
    campaignId,
    campaignName: campaign.name,
    totalBudget,
    totalAllocated,
    totalSpent,
    totalRemaining: totalAllocated - totalSpent,
    unallocated: Math.max(0, totalBudget - totalAllocated),
    usedBudgetPct: totalAllocated > 0 ? Math.round((totalSpent / totalAllocated) * 100) : 0,
    roi: campaign.estimatedRoi ?? campaign.roi ?? 0,
    departments,
  };
}

/** Somme de toutes les campagnes = même logique que le backend financial.summary. */
export function workspaceFinancialFromHub(hub: MarketingHub): CampaignFinancialView {
  const fin = hub.financial?.summary;
  if (fin && hub.financial?.departmentTable?.length) {
    return {
      campaignId: "workspace",
      campaignName: "Toutes les campagnes",
      totalBudget: fin.totalBudget,
      totalAllocated: fin.totalAllocated,
      totalSpent: fin.totalSpent,
      totalRemaining: fin.totalRemaining,
      unallocated: fin.unallocated,
      usedBudgetPct: fin.usedBudgetPct,
      roi: fin.avgRoi,
      departments: hub.financial.departmentTable,
    };
  }

  let totalBudget = 0;
  let totalAllocated = 0;
  let totalSpent = 0;
  let roiSum = 0;
  const agg: Record<string, DepartmentFinancialRow> = {};

  for (const c of hub.campaigns) {
    const cf = campaignFinancialFromHub(hub, c.id);
    if (!cf) continue;
    totalBudget += cf.totalBudget;
    totalAllocated += cf.totalAllocated;
    totalSpent += cf.totalSpent;
    roiSum += cf.roi;
    for (const d of cf.departments) {
      if (!agg[d.departmentKey]) {
        agg[d.departmentKey] = { ...d, allocated: 0, spent: 0, remaining: 0 };
      }
      const a = agg[d.departmentKey];
      a.allocated += d.allocated;
      a.spent += d.spent;
      a.remaining += d.remaining;
      a.status = departmentStatus(a.allocated, a.spent);
    }
  }

  return {
    campaignId: "workspace",
    campaignName: "Toutes les campagnes",
    totalBudget,
    totalAllocated,
    totalSpent,
    totalRemaining: totalAllocated - totalSpent,
    unallocated: Math.max(0, totalBudget - totalAllocated),
    usedBudgetPct: totalAllocated > 0 ? Math.round((totalSpent / totalAllocated) * 100) : 0,
    roi: hub.campaigns.length ? roiSum / hub.campaigns.length : 0,
    departments: Object.values(agg),
  };
}
