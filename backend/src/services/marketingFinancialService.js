import { DesignCampaign } from "../models/DesignCampaign.js";
import { DesignCampaignDepartmentBudget } from "../models/DesignCampaignDepartmentBudget.js";
import { DesignSpendingRecord } from "../models/DesignSpendingRecord.js";
import { DesignDepartmentExpense } from "../models/DesignDepartmentExpense.js";
import { DesignContentPost } from "../models/DesignContentPost.js";
import { DesignMarketingReport } from "../models/DesignMarketingReport.js";
import { DesignMarketingApproval } from "../models/DesignMarketingApproval.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

/** Map spending category → department when departmentKey not set. */
export function categoryToDepartment(category) {
  const map = {
    ads: "ads",
    influencer: "influencers",
    promotion: "social_media",
    collaboration: "influencers",
    platform: "social_media",
    print: "flyers_print",
    other: "social_media",
  };
  return map[category] ?? "social_media";
}

export function departmentStatus(allocated, spent) {
  if (allocated <= 0) return "healthy";
  const pct = spent / allocated;
  if (spent > allocated) return "over_budget";
  if (pct >= 0.85) return "near_limit";
  return "healthy";
}

/** Sync spent amounts from spending records + manual expenses into department budgets. */
export async function syncDepartmentSpending(tenantId, workspaceId, campaignId) {
  const s = { ...scope(tenantId, workspaceId), campaignId };
  const records = await DesignSpendingRecord.find({
    ...s,
    status: "completed",
  }).lean();
  const manual = await DesignDepartmentExpense.find({
    ...s,
    source: { $in: ["manual", "sync"] },
  }).lean();

  const byDept = {};
  for (const r of records) {
    const key = r.departmentKey ?? categoryToDepartment(r.category);
    byDept[key] = (byDept[key] || 0) + (r.amount || 0);
  }
  for (const e of manual) {
    byDept[e.departmentKey] = (byDept[e.departmentKey] || 0) + (e.amount || 0);
  }

  const rows = await DesignCampaignDepartmentBudget.find(s);
  for (const row of rows) {
    if (row.spentTracking === "manual") {
      delete byDept[row.departmentKey];
      continue;
    }
    const spent = byDept[row.departmentKey] ?? 0;
    row.spentAmount = spent;
    row.spentTracking = "synced";
    await row.save();
    delete byDept[row.departmentKey];
  }

  return DesignCampaignDepartmentBudget.find(s).lean();
}

/** Sum department spent into campaign-level totals for dashboard display. */
export async function syncCampaignDepartmentSpentTotals(tenantId, workspaceId, campaignId) {
  const rows = await DesignCampaignDepartmentBudget.find({
    ...scope(tenantId, workspaceId),
    campaignId,
  }).lean();
  const totalSpent = rows.reduce((s, r) => s + (r.spentAmount || 0), 0);
  const sm = rows.find((r) => r.departmentKey === "social_media");
  const campaign = await DesignCampaign.findOne({ ...scope(tenantId, workspaceId), _id: campaignId });
  if (!campaign) return;
  campaign.spent = totalSpent;
  if (sm) {
    campaign.socialMediaSpent = sm.spentAmount ?? 0;
  }
  await campaign.save();
}

export async function syncAllCampaignDepartmentSpending(tenantId, workspaceId) {
  const campaigns = await DesignCampaign.find(scope(tenantId, workspaceId)).select("_id").lean();
  for (const c of campaigns) {
    await syncDepartmentSpending(tenantId, workspaceId, c._id);
    await syncCampaignDepartmentSpentTotals(tenantId, workspaceId, c._id);
  }
}

export function mapDepartmentRow(row) {
  const allocated = row.allocatedAmount ?? 0;
  const spent = row.spentAmount ?? 0;
  const remaining = allocated - spent;
  return {
    id: String(row._id),
    campaignId: String(row.campaignId),
    departmentKey: row.departmentKey,
    label: row.label,
    allocated,
    spent,
    remaining,
    status: departmentStatus(allocated, spent),
    utilizationPct: allocated > 0 ? Math.round((spent / allocated) * 100) : 0,
    spentTracking: row.spentTracking ?? "synced",
  };
}

/** Financial tracking payload for marketing budget center. */
export async function buildFinancialTracking(tenantId, workspaceId, campaignId) {
  await syncDepartmentSpending(tenantId, workspaceId, campaignId);
  const campaign = await DesignCampaign.findOne({ ...scope(tenantId, workspaceId), _id: campaignId }).lean();
  if (!campaign) return null;

  const deptRows = await DesignCampaignDepartmentBudget.find({
    ...scope(tenantId, workspaceId),
    campaignId,
  }).lean();

  const departments = deptRows.map(mapDepartmentRow);
  const totalBudget = campaign.budget ?? 0;
  const totalAllocated = departments.reduce((s, d) => s + d.allocated, 0);
  const totalSpent = departments.reduce((s, d) => s + d.spent, 0);
  const totalRemaining = totalAllocated - totalSpent;
  const unallocated = Math.max(0, totalBudget - totalAllocated);

  const roi = campaign.estimatedRoi ?? campaign.roi ?? 0;
  const efficiency = totalSpent > 0 ? Math.round((roi / (totalSpent / 1000)) * 10) / 10 : 0;

  return {
    campaignId: String(campaign._id),
    campaignName: campaign.name,
    totalBudget,
    totalAllocated,
    totalSpent,
    totalRemaining,
    unallocated,
    budgetUtilizationPct: totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0,
    allocationPct: totalBudget > 0 ? Math.round((totalAllocated / totalBudget) * 100) : 0,
    roi,
    budgetEfficiency: efficiency,
    departments,
    socialMedia: departments.find((d) => d.departmentKey === "social_media") ?? null,
  };
}

export async function buildWorkspaceFinancialOverview(tenantId, workspaceId) {
  await syncAllCampaignDepartmentSpending(tenantId, workspaceId);
  const campaigns = await DesignCampaign.find(scope(tenantId, workspaceId)).sort({ updatedAt: -1 }).lean();
  const allDepts = await DesignCampaignDepartmentBudget.find(scope(tenantId, workspaceId)).lean();

  const byCampaign = {};
  for (const d of allDepts) {
    const cid = String(d.campaignId);
    if (!byCampaign[cid]) byCampaign[cid] = [];
    byCampaign[cid].push(mapDepartmentRow(d));
  }

  const campaignSummaries = campaigns.map((c) => {
    const depts = byCampaign[String(c._id)] ?? [];
    const totalBudget = c.budget ?? 0;
    const totalAllocated = depts.reduce((s, d) => s + d.allocated, 0);
    const totalSpent = depts.reduce((s, d) => s + d.spent, 0);
    return {
      campaignId: String(c._id),
      campaignName: c.name,
      status: c.status,
      totalBudget,
      totalAllocated,
      totalSpent,
      totalRemaining: totalAllocated - totalSpent,
      roi: c.estimatedRoi ?? c.roi ?? 0,
      departments: depts,
    };
  });

  const totalBudget = campaignSummaries.reduce((s, c) => s + c.totalBudget, 0);
  const totalAllocated = campaignSummaries.reduce((s, c) => s + c.totalAllocated, 0);
  const totalSpent = campaignSummaries.reduce((s, c) => s + c.totalSpent, 0);

  const aggregatedDepartments = {};
  for (const d of allDepts) {
    const m = mapDepartmentRow(d);
    if (!aggregatedDepartments[m.departmentKey]) {
      aggregatedDepartments[m.departmentKey] = {
        departmentKey: m.departmentKey,
        label: m.label,
        allocated: 0,
        spent: 0,
        remaining: 0,
        status: "healthy",
      };
    }
    const a = aggregatedDepartments[m.departmentKey];
    a.allocated += m.allocated;
    a.spent += m.spent;
    a.remaining += m.remaining;
    a.status = departmentStatus(a.allocated, a.spent);
    a.utilizationPct = a.allocated > 0 ? Math.round((a.spent / a.allocated) * 100) : 0;
  }

  return {
    summary: {
      totalBudget,
      totalAllocated,
      totalSpent,
      totalRemaining: totalAllocated - totalSpent,
      unallocated: Math.max(0, totalBudget - totalAllocated),
      usedBudgetPct: totalAllocated > 0 ? Math.round((totalSpent / totalAllocated) * 100) : 0,
      avgRoi:
        campaignSummaries.length > 0
          ? Math.round(
              (campaignSummaries.reduce((s, c) => s + c.roi, 0) / campaignSummaries.length) * 10
            ) / 10
          : 0,
    },
    campaigns: campaignSummaries,
    departmentTable: Object.values(aggregatedDepartments),
    departmentSpendingChart: Object.values(aggregatedDepartments).map((d) => ({
      label: d.label,
      value: d.spent,
      secondary: d.allocated,
    })),
  };
}

/** Lightweight marketing insights (computed, not ML). */
export async function computeMarketingInsights(tenantId, workspaceId) {
  const financial = await buildWorkspaceFinancialOverview(tenantId, workspaceId);
  const campaigns = await DesignCampaign.find(scope(tenantId, workspaceId)).lean();
  const posts = await DesignContentPost.find(scope(tenantId, workspaceId)).lean();
  const now = new Date();
  const insights = [];

  for (const d of financial.departmentTable) {
    if (d.status === "over_budget") {
      insights.push({
        id: `over-${d.departmentKey}`,
        type: "budget_alert",
        severity: "high",
        title: `${d.label} over budget`,
        message: `Spent $${d.spent.toLocaleString()} vs $${d.allocated.toLocaleString()} allocated.`,
        action: "budget",
      });
    } else if (d.status === "near_limit") {
      insights.push({
        id: `near-${d.departmentKey}`,
        type: "budget_alert",
        severity: "medium",
        title: `${d.label} near limit`,
        message: `${d.utilizationPct ?? Math.round((d.spent / d.allocated) * 100)}% of allocation used.`,
        action: "budget",
      });
    }
  }

  for (const c of campaigns) {
    if (c.deadline && new Date(c.deadline) < new Date(now.getTime() + 3 * 86400000) && c.status === "active") {
      insights.push({
        id: `delay-${c._id}`,
        type: "deadline_risk",
        severity: "medium",
        title: `Deadline approaching: ${c.name}`,
        message: `Launch/deadline within 3 days.`,
        action: "campaigns",
      });
    }
    if (c.status === "active" && (c.estimatedRoi ?? c.roi ?? 0) < 1) {
      insights.push({
        id: `risk-${c._id}`,
        type: "campaign_risk",
        severity: "low",
        title: `Low ROI signal: ${c.name}`,
        message: "Review strategy and channel mix.",
        action: "analytics",
      });
    }
  }

  const delayedPosts = posts.filter(
    (p) =>
      p.scheduledAt &&
      new Date(p.scheduledAt) < now &&
      p.workflowStatus !== "published" &&
      p.status !== "published"
  );
  if (delayedPosts.length > 0) {
    insights.push({
      id: "delayed-content",
      type: "engagement_alert",
      severity: "medium",
      title: "Delayed content",
      message: `${delayedPosts.length} post(s) past schedule — engagement may suffer.`,
      action: "campaigns",
    });
  }

  const platformEngagement = {};
  for (const p of posts) {
    if (!p.platform) continue;
    platformEngagement[p.platform] = (platformEngagement[p.platform] || 0) + (p.engagement || 0);
  }
  const topPlatform = Object.entries(platformEngagement).sort((a, b) => b[1] - a[1])[0];
  if (topPlatform) {
    insights.push({
      id: "top-channel",
      type: "performance",
      severity: "info",
      title: `High-performing channel: ${topPlatform[0]}`,
      message: `Strongest engagement in current content mix.`,
      action: "analytics",
    });
  }

  const pendingLaunch = await DesignMarketingApproval.countDocuments({
    ...scope(tenantId, workspaceId),
    subjectType: "launch",
    status: "pending",
  });
  if (pendingLaunch > 0) {
    insights.push({
      id: "launch-approval",
      type: "workflow",
      severity: "info",
      title: "Launch approval pending",
      message: `${pendingLaunch} campaign launch(es) awaiting your validation.`,
      action: "approvals",
    });
  }

  return insights.slice(0, 12);
}

/** Auto-generate structured campaign report for PDF export. */
export async function generateAutoReport(tenantId, workspaceId, userId, body) {
  const campaignId = body.campaignId;
  const kind = body.kind ?? "campaign";
  const campaign = campaignId
    ? await DesignCampaign.findOne({ ...scope(tenantId, workspaceId), _id: campaignId }).lean()
    : null;

  const financial = campaignId
    ? await buildFinancialTracking(tenantId, workspaceId, campaignId)
    : await buildWorkspaceFinancialOverview(tenantId, workspaceId);

  const posts = campaignId
    ? await DesignContentPost.find({ ...scope(tenantId, workspaceId), campaignId }).lean()
    : await DesignContentPost.find(scope(tenantId, workspaceId)).limit(50).lean();

  const totalEngagement = posts.reduce((s, p) => s + (p.engagement || 0), 0);
  const published = posts.filter((p) => p.workflowStatus === "published" || p.status === "published").length;

  const sections = {
    executiveSummary: {
      title: "Executive Summary",
      body: campaign
        ? `${campaign.name}: ${campaign.objectives || campaign.goal || "Active marketing initiative"}. Budget $${(campaign.budget ?? 0).toLocaleString()} with ${published} published assets and ${totalEngagement.toLocaleString()} total engagement.`
        : `Workspace marketing overview across ${financial.campaigns?.length ?? 0} campaigns.`,
    },
    budgetOverview: {
      title: "Budget Overview",
      body: financial.summary
        ? `Total budget $${financial.summary.totalBudget?.toLocaleString()}. Allocated $${financial.summary.totalAllocated?.toLocaleString()}, spent $${financial.summary.totalSpent?.toLocaleString()}, remaining $${financial.summary.totalRemaining?.toLocaleString()}.`
        : financial.totalBudget
          ? `Campaign budget $${financial.totalBudget.toLocaleString()}. Spent $${financial.totalSpent.toLocaleString()}, remaining $${financial.totalRemaining.toLocaleString()}.`
          : "",
      table: financial.departments ?? financial.departmentTable ?? [],
    },
    performanceAnalytics: {
      title: "Performance Analytics",
      engagement: totalEngagement,
      postsTotal: posts.length,
      postsPublished: published,
      platformBreakdown: Object.entries(
        posts.reduce((acc, p) => {
          const k = p.platform || "Other";
          acc[k] = (acc[k] || 0) + 1;
          return acc;
        }, {})
      ).map(([platform, count]) => ({ platform, count })),
    },
    roiAnalysis: {
      title: "ROI Analysis",
      roi: campaign ? (campaign.estimatedRoi ?? campaign.roi ?? 0) : financial.summary?.avgRoi ?? 0,
      budgetEfficiency: financial.budgetEfficiency ?? financial.summary?.avgRoi ?? 0,
    },
    campaignInsights: {
      title: "Campaign Insights",
      items: (financial.campaigns ?? []).slice(0, 5).map((c) => ({
        name: c.campaignName,
        spent: c.totalSpent,
        roi: c.roi,
      })),
    },
    recommendations: {
      title: "Recommendations",
      items: [
        "Reallocate underused department budgets before launch.",
        "Approve high-ROI channels for additional spend.",
        "Resolve pending launch approvals to stay on timeline.",
      ],
    },
  };

  const title =
    body.title ??
    (campaign
      ? `${campaign.name} — ${kind.replace(/_/g, " ")} report`
      : `Marketing ${kind} report — ${new Date().toLocaleDateString()}`);

  const doc = await DesignMarketingReport.create({
    ...scope(tenantId, workspaceId),
    campaignId: campaignId || undefined,
    title,
    kind,
    source: "auto",
    dateFrom: body.dateFrom ? new Date(body.dateFrom) : undefined,
    dateTo: body.dateTo ? new Date(body.dateTo) : new Date(),
    sections,
    fileName: `${title.replace(/\s+/g, "-").toLowerCase()}.pdf`,
    mimeType: "application/pdf",
    generatedBy: userId,
    uploadedBy: userId,
  });

  return {
    ...doc.toJSON(),
    id: String(doc._id),
    campaignId: doc.campaignId ? String(doc.campaignId) : undefined,
  };
}

