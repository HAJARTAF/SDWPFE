import { DesignCampaign } from "../models/DesignCampaign.js";
import { DesignCampaignDepartmentBudget } from "../models/DesignCampaignDepartmentBudget.js";
import { DesignMarketingStrategy } from "../models/DesignMarketingStrategy.js";
import { DesignMarketingReport } from "../models/DesignMarketingReport.js";
import { DesignMarketingApproval } from "../models/DesignMarketingApproval.js";
import { DesignMarketingResource } from "../models/DesignMarketingResource.js";
import { DesignCalendarEvent } from "../models/DesignCalendarEvent.js";
import { DesignNotification } from "../models/DesignNotification.js";
import { DesignCreativeRequest } from "../models/DesignCreativeRequest.js";
import { DesignAsset } from "../models/DesignAsset.js";
import { DesignRevision } from "../models/DesignRevision.js";
import { DesignContentPost } from "../models/DesignContentPost.js";
import { DesignSpendingRecord } from "../models/DesignSpendingRecord.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";
import { DesignMarketingPlan } from "../models/DesignMarketingPlan.js";
import { DesignProject } from "../models/DesignProject.js";
import {
  createDesignNotification,
  notifyWorkspaceRoles,
  recordDesignActivity,
  upsertProjectTimelineEvent,
} from "./designSyncService.js";
import {
  createScheduledPost,
  createCreativeRequest as smCreateCreativeRequest,
} from "./socialMediaManagerService.js";
import {
  getBudgetOverview,
  mapCampaignBudget,
  marketingCreateCampaign as budgetCreateCampaign,
  marketingUpdateCampaignBudget,
  reviewBudgetRequest,
} from "./designBudgetService.js";
import {
  buildWorkspaceFinancialOverview,
  computeMarketingInsights,
  generateAutoReport,
  syncAllCampaignDepartmentSpending,
  syncCampaignDepartmentSpentTotals,
} from "./marketingFinancialService.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export const DEPARTMENT_BUDGET_KEYS = [
  { key: "social_media", label: "Social Media" },
  { key: "flyers_print", label: "Flyers & Print" },
  { key: "ads", label: "Advertising" },
  { key: "influencers", label: "Influencers" },
  { key: "design_creative", label: "Design & Creative" },
  { key: "branding_assets", label: "Branding Assets" },
  { key: "partnerships", label: "Partnerships" },
  { key: "emergency_reserve", label: "Emergency Reserve" },
];

export const CAMPAIGN_TYPE_LABELS = {
  social_media: "Social Media Campaign",
  flyer: "Flyer Campaign",
  branding: "Branding Campaign",
  product_launch: "Product Launch",
  influencer: "Influencer Campaign",
  event_promotion: "Event Promotion",
  advertisement: "Advertisement Campaign",
  partnership: "Partnership Campaign",
};

async function notifyRoleUsers({ tenantId, workspaceId, roles, type, title, body, linkKind, linkId }) {
  return notifyWorkspaceRoles({ tenantId, workspaceId, type, title, body, linkKind, linkId }, roles);
}

function mapCampaign(c) {
  const base = mapCampaignBudget(c);
  return {
    ...base,
    campaignType: c.campaignType ?? "social_media",
    objectives: c.objectives ?? c.goal ?? "",
    targetAudience: c.targetAudience ?? "",
    strategyNotes: c.strategyNotes ?? "",
    launchDate: c.launchDate,
    deadline: c.deadline,
    estimatedRoi: c.estimatedRoi ?? c.roi ?? 0,
    assignedTeamRoles: c.assignedTeamRoles ?? [],
    attachments: c.attachments ?? [],
  };
}

async function syncDepartmentBudgetsToCampaign(tenantId, workspaceId, campaignId) {
  const rows = await DesignCampaignDepartmentBudget.find({
    ...scope(tenantId, workspaceId),
    campaignId,
  }).lean();
  const sm = rows.find((r) => r.departmentKey === "social_media");
  const campaign = await DesignCampaign.findById(campaignId);
  if (!campaign || !sm) return;
  const prev = campaign.socialMediaAllocated ?? 0;
  campaign.socialMediaAllocated = sm.allocatedAmount ?? 0;
  if (sm.allocatedAmount !== prev) {
    campaign.allocatedAt = new Date();
  }
  await campaign.save();
  if (sm.allocatedAmount > 0 && sm.allocatedAmount !== prev) {
    await notifyRoleUsers({
      tenantId,
      workspaceId,
      roles: ["teacher", "owner", "admin"],
      type: "budget_allocated",
      title: "Department budget allocated",
      body: `${campaign.name}: $${sm.allocatedAmount.toLocaleString()} for Social Media`,
      linkKind: "campaign",
      linkId: String(campaign._id),
    });
  }
}

export async function getMarketingHub(tenantId, workspaceId, userId) {
  await syncAllCampaignDepartmentSpending(tenantId, workspaceId);
  const s = scope(tenantId, workspaceId);
  const now = new Date();
  const monthAhead = new Date(now);
  monthAhead.setMonth(monthAhead.getMonth() + 2);

  const [
    campaigns,
    departmentBudgets,
    strategies,
    reports,
    approvals,
    resources,
    events,
    creativeRequests,
    assets,
    revisions,
    posts,
    budget,
    teamAccesses,
    notifications,
    plans,
    financial,
    insights,
    projects,
  ] = await Promise.all([
    DesignCampaign.find(s).sort({ updatedAt: -1 }).lean(),
    DesignCampaignDepartmentBudget.find(s).lean(),
    DesignMarketingStrategy.find(s).lean(),
    DesignMarketingReport.find(s).sort({ createdAt: -1 }).limit(50).lean(),
    DesignMarketingApproval.find(s).sort({ createdAt: -1 }).limit(50).lean(),
    DesignMarketingResource.find(s).sort({ createdAt: -1 }).limit(40).lean(),
    DesignCalendarEvent.find({
      ...s,
      $or: [{ audience: "marketing" }, { audience: "all" }],
      startAt: { $gte: new Date(now.getFullYear(), now.getMonth() - 1, 1), $lte: monthAhead },
    })
      .sort({ startAt: 1 })
      .lean(),
    DesignCreativeRequest.find(s).sort({ updatedAt: -1 }).limit(30).lean(),
    DesignAsset.find(s).sort({ updatedAt: -1 }).limit(20).lean(),
    DesignRevision.find(s).sort({ updatedAt: -1 }).limit(20).lean(),
    DesignContentPost.find(s).sort({ scheduledAt: -1 }).limit(30).lean(),
    getBudgetOverview(tenantId, workspaceId),
    UserWorkspaceAccess.find({ tenantId, workspaceId })
      .populate("userId", "name email")
      .lean(),
    DesignNotification.find({ tenantId, workspaceId, userId }).sort({ createdAt: -1 }).limit(30).lean(),
    DesignMarketingPlan.find(s).sort({ updatedAt: -1 }).lean(),
    buildWorkspaceFinancialOverview(tenantId, workspaceId),
    computeMarketingInsights(tenantId, workspaceId),
    DesignProject.find({ ...s, archived: false })
      .select("name projectCode clientName status dueDate")
      .sort({ name: 1 })
      .lean(),
  ]);

  const mappedCampaigns = campaigns.map(mapCampaign);
  const activeCampaigns = mappedCampaigns.filter((c) => c.status === "active");
  const pendingApprovals = approvals.filter((a) => a.status === "pending");
  const totalBudget = mappedCampaigns.reduce((sum, c) => sum + (c.totalBudget || 0), 0);
  const totalAllocated = financial.summary.totalAllocated;
  const totalSpent = financial.summary.totalSpent;
  const avgRoi =
    activeCampaigns.length > 0
      ? activeCampaigns.reduce((s, c) => s + (c.estimatedRoi || c.roi || 0), 0) / activeCampaigns.length
      : 0;

  const launches = events.filter((e) => e.eventType === "launch").slice(0, 6);
  const upcomingDeadlines = mappedCampaigns
    .filter((c) => c.deadline && new Date(c.deadline) > now)
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
    .slice(0, 5);

  const team = teamAccesses
    .filter((a) => a.userId)
    .map((a) => ({
      userId: String(a.userId._id),
      name: a.userId.name,
      email: a.userId.email,
      role: a.workspaceRole,
    }));

  /** ROI only — do not mix with budget on same axis. */
  const roiChartData = mappedCampaigns.slice(0, 6).map((c, i) => ({
    label: c.name?.slice(0, 12) ?? `C${i + 1}`,
    value: Number(c.estimatedRoi ?? c.roi ?? 0),
  }));

  const budgetChartData = mappedCampaigns.slice(0, 6).map((c, i) => ({
    label: c.name?.slice(0, 12) ?? `C${i + 1}`,
    value: c.totalBudget ?? c.budget ?? 0,
    secondary: financial.campaigns.find((fc) => fc.campaignId === c.id)?.totalSpent ?? c.socialMediaSpent ?? 0,
  }));

  const spendingRecordCount = await DesignSpendingRecord.countDocuments(s);

  return {
    role: "marketing",
    meta: {
      dataSource: "mongodb",
      syncedAt: new Date().toISOString(),
      spendingRecordCount,
      description:
        "Budgets from DesignCampaign + DesignCampaignDepartmentBudget. Spent synced from DesignSpendingRecord (Social Media operations).",
    },
    stats: {
      activeCampaigns: activeCampaigns.length,
      totalCampaigns: mappedCampaigns.length,
      totalBudget,
      totalAllocated,
      totalSpent,
      totalRemaining: financial.summary.totalRemaining,
      budgetUsedPct: financial.summary.usedBudgetPct,
      allocationPct: totalBudget > 0 ? Math.round((totalAllocated / totalBudget) * 100) : 0,
      pendingApprovals: pendingApprovals.length,
      upcomingLaunches: launches.length,
      unreadNotifications: notifications.filter((n) => !n.readAt).length,
      openBudgetRequests: budget.budgetRequests?.filter((r) => r.status === "pending").length ?? 0,
      avgRoi: Math.round(avgRoi * 10) / 10,
      reportsCount: reports.length,
    },
    campaigns: mappedCampaigns,
    departmentBudgets: departmentBudgets.map((d) => {
      const allocated = d.allocatedAmount ?? 0;
      const spent = d.spentAmount ?? 0;
      return {
        ...d,
        id: String(d._id),
        campaignId: String(d.campaignId),
        remaining: allocated - spent,
        spentTracking: d.spentTracking ?? "synced",
        status: spent > allocated ? "over_budget" : spent >= allocated * 0.85 ? "near_limit" : "healthy",
      };
    }),
    financial,
    insights,
    plans: plans.map((p) => ({
      ...p,
      id: String(p._id),
      linkedCampaignIds: (p.linkedCampaignIds ?? []).map(String),
    })),
    strategies: strategies.map((st) => ({
      ...st,
      id: String(st._id),
      campaignId: String(st.campaignId),
    })),
    reports: reports.map((r) => ({ ...r, id: String(r._id), campaignId: r.campaignId ? String(r.campaignId) : undefined })),
    approvals: pendingApprovals.concat(approvals.filter((a) => a.status !== "pending").slice(0, 10)).map((a) => ({
      ...a,
      id: String(a._id),
      campaignId: a.campaignId ? String(a.campaignId) : undefined,
    })),
    resources: resources.map((r) => ({
      ...r,
      id: String(r._id),
      campaignId: r.campaignId ? String(r.campaignId) : undefined,
    })),
    events: events.map((e) => ({
      ...e,
      id: String(e._id),
      campaignId: e.campaignId ? String(e.campaignId) : undefined,
    })),
    creativeRequests: creativeRequests.map((cr) => ({
      ...cr,
      id: String(cr._id),
      campaignId: cr.campaignId ? String(cr.campaignId) : undefined,
    })),
    assets: assets.map((a) => ({ ...a, id: String(a._id) })),
    revisions: revisions.map((r) => ({ ...r, id: String(r._id) })),
    posts: posts.map((p) => ({
      ...p,
      id: String(p._id),
      campaignId: p.campaignId ? String(p.campaignId) : undefined,
    })),
    budget,
    team,
    notifications: notifications.map((n) => ({ ...n, id: String(n._id) })),
    widgets: {
      launches,
      upcomingDeadlines,
      pendingApprovals: pendingApprovals.slice(0, 5),
      teamActivity: team.slice(0, 8),
      budgetSummary: budget.summary,
      financialSummary: financial.summary,
      departmentTable: financial.departmentTable,
    },
    chartData: roiChartData,
    roiChartData,
    budgetChartData,
    departmentKeys: DEPARTMENT_BUDGET_KEYS,
    campaignTypeLabels: CAMPAIGN_TYPE_LABELS,
    projects: projects.map((p) => ({
      id: String(p._id),
      name: p.name,
      projectCode: p.projectCode,
      clientName: p.clientName,
      status: p.status,
      dueDate: p.dueDate,
    })),
  };
}

export async function marketingCreateFullCampaign(tenantId, workspaceId, userId, body) {
  const campaign = await budgetCreateCampaign(tenantId, workspaceId, userId, {
    name: body.name,
    description: body.description,
    goal: body.objectives ?? body.goal,
    budget: body.budget ?? body.totalBudget,
    socialMediaAllocated: body.socialMediaAllocated ?? 0,
    platforms: body.platforms,
    status: body.status ?? "draft",
    startDate: body.startDate ?? body.launchDate,
    endDate: body.endDate ?? body.deadline,
  });

  const doc = await DesignCampaign.findById(campaign.id);
  if (doc) {
    doc.campaignType = body.campaignType ?? "social_media";
    doc.objectives = body.objectives ?? body.goal ?? "";
    doc.targetAudience = body.targetAudience ?? "";
    doc.strategyNotes = body.strategyNotes ?? "";
    doc.launchDate = body.launchDate ? new Date(body.launchDate) : doc.startDate;
    doc.deadline = body.deadline ? new Date(body.deadline) : doc.endDate;
    doc.estimatedRoi = body.estimatedRoi ?? 0;
    doc.assignedTeamRoles = body.assignedTeamRoles ?? [];
    doc.attachments = body.attachments ?? [];
    doc.projectId = body.projectId;
    await doc.save();
  }

  if (Array.isArray(body.departmentAllocations) && body.departmentAllocations.length) {
    await setDepartmentBudgets(tenantId, workspaceId, userId, campaign.id, body.departmentAllocations);
  }

  if (body.strategy) {
    await upsertMarketingStrategy(tenantId, workspaceId, userId, campaign.id, body.strategy);
  }

  await notifyRoleUsers({
    tenantId,
    workspaceId,
    roles: ["teacher", "manager", "member"],
    type: "campaign_created",
    title: "New marketing campaign",
    body: body.name,
    linkKind: "campaign",
    linkId: campaign.id,
  });
  await notifyRoleUsers({
    tenantId,
    workspaceId,
    roles: ["manager"],
    type: "campaign_created",
    title: "PM: new marketing campaign",
    body: `${body.name}${body.projectId ? " (project linked)" : ""}`,
    linkKind: "campaigns",
    linkId: campaign.id,
  });
  if (body.projectId) {
    const launchAt = body.launchDate ? new Date(body.launchDate) : new Date();
    await upsertProjectTimelineEvent({
      tenantId,
      workspaceId,
      projectId: body.projectId,
      title: `Campaign: ${body.name}`,
      startAt: launchAt,
      endAt: launchAt,
      createdBy: userId,
    });
  }

  return mapCampaign((await DesignCampaign.findById(campaign.id)).toJSON());
}

export async function marketingUpdateCampaign(tenantId, workspaceId, userId, campaignId, body) {
  const c = await DesignCampaign.findOne({ ...scope(tenantId, workspaceId), _id: campaignId });
  if (!c) return null;

  const fields = [
    "name",
    "description",
    "status",
    "campaignType",
    "objectives",
    "targetAudience",
    "strategyNotes",
    "platforms",
    "estimatedRoi",
    "assignedTeamRoles",
    "attachments",
  ];
  for (const f of fields) {
    if (body[f] !== undefined) c[f] = body[f];
  }
  if (body.goal !== undefined) c.goal = body.goal;
  if (body.launchDate) c.launchDate = new Date(body.launchDate);
  if (body.deadline) c.deadline = new Date(body.deadline);
  if (body.startDate) c.startDate = new Date(body.startDate);
  if (body.endDate) c.endDate = new Date(body.endDate);
  if (body.budget !== undefined) c.budget = body.budget;
  await c.save();

  if (body.socialMediaAllocated !== undefined || body.budget !== undefined) {
    await marketingUpdateCampaignBudget(tenantId, workspaceId, userId, campaignId, body);
  }

  if (body.departmentAllocations) {
    await setDepartmentBudgets(tenantId, workspaceId, userId, campaignId, body.departmentAllocations);
  }

  return mapCampaign((await DesignCampaign.findById(campaignId)).toJSON());
}

export async function setDepartmentBudgets(tenantId, workspaceId, userId, campaignId, allocations) {
  const campaign = await DesignCampaign.findOne({ ...scope(tenantId, workspaceId), _id: campaignId });
  if (!campaign) return null;

  let totalAlloc = 0;
  for (const row of allocations) {
    const key = row.departmentKey ?? row.key;
    const label =
      row.label ?? DEPARTMENT_BUDGET_KEYS.find((d) => d.key === key)?.label ?? key;
    const amount = Number(row.allocatedAmount ?? row.amount ?? 0);
    totalAlloc += amount;
    const $set = {
      label,
      allocatedAmount: amount,
      notes: row.notes ?? "",
      updatedBy: userId,
    };
    if (row.spentAmount !== undefined && row.spentAmount !== null) {
      $set.spentAmount = Math.max(0, Number(row.spentAmount));
      $set.spentTracking = "manual";
    }
    await DesignCampaignDepartmentBudget.findOneAndUpdate(
      { tenantId, workspaceId, campaignId, departmentKey: key },
      { $set },
      { upsert: true, new: true }
    );
  }

  if (totalAlloc > (campaign.budget || 0) && (campaign.budget || 0) > 0) {
    const err = new Error("Department allocations exceed campaign budget");
    err.statusCode = 400;
    throw err;
  }

  await syncCampaignDepartmentSpentTotals(tenantId, workspaceId, campaignId);
  await syncDepartmentBudgetsToCampaign(tenantId, workspaceId, campaignId);
  const rows = await DesignCampaignDepartmentBudget.find({ ...scope(tenantId, workspaceId), campaignId }).lean();
  return rows.map((d) => ({ ...d, id: String(d._id), campaignId: String(d.campaignId) }));
}

export async function upsertMarketingStrategy(tenantId, workspaceId, userId, campaignId, body) {
  const doc = await DesignMarketingStrategy.findOneAndUpdate(
    { ...scope(tenantId, workspaceId), campaignId },
    {
      $set: {
        communicationStrategy: body.communicationStrategy ?? "",
        audienceTargeting: body.audienceTargeting ?? "",
        launchStrategy: body.launchStrategy ?? "",
        contentDirection: body.contentDirection ?? "",
        promotionStrategy: body.promotionStrategy ?? "",
        phases: body.phases ?? [],
        milestones: body.milestones ?? [],
        updatedBy: userId,
      },
    },
    { upsert: true, new: true }
  );

  if (body.strategyNotes) {
    await DesignCampaign.updateOne(
      { _id: campaignId },
      { $set: { strategyNotes: body.strategyNotes } }
    );
  }

  await notifyRoleUsers({
    tenantId,
    workspaceId,
    roles: ["teacher", "manager"],
    type: "strategy_updated",
    title: "Marketing strategy updated",
    body: "Review campaign strategy notes",
    linkKind: "campaign",
    linkId: String(campaignId),
  });

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId: body.projectId,
    type: "strategy_updated",
    title: "Marketing strategy updated",
    body: "",
    metadata: { campaignId: String(campaignId) },
  });

  return { ...doc.toJSON(), id: String(doc._id), campaignId: String(doc.campaignId) };
}

export async function createMarketingCalendarEvent(tenantId, workspaceId, userId, body) {
  const doc = await DesignCalendarEvent.create({
    ...scope(tenantId, workspaceId),
    title: body.title.trim(),
    description: body.description ?? "",
    eventType: body.eventType ?? "meeting",
    startAt: new Date(body.startAt),
    endAt: new Date(body.endAt ?? body.startAt),
    audience: body.audience ?? "marketing",
    campaignId: body.campaignId,
    projectId: body.projectId,
    createdBy: userId,
  });

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId: body.projectId,
    type: "calendar_event_created",
    title: `Calendar event "${doc.title}" created`,
    body: "",
    metadata: { campaignId: body.campaignId ? String(body.campaignId) : undefined, audience: doc.audience },
  });

  return { ...doc.toJSON(), id: String(doc._id), campaignId: body.campaignId ? String(body.campaignId) : undefined };
}

export async function createMarketingReport(tenantId, workspaceId, userId, body) {
  const doc = await DesignMarketingReport.create({
    ...scope(tenantId, workspaceId),
    title: body.title.trim(),
    description: body.description ?? "",
    kind: body.kind ?? "performance",
    campaignId: body.campaignId,
    fileName: body.fileName ?? `${body.title}.pdf`,
    fileUrl: body.fileUrl ?? "",
    mimeType: body.mimeType ?? "application/pdf",
    uploadedBy: userId,
  });
  return { ...doc.toJSON(), id: String(doc._id), campaignId: body.campaignId ? String(body.campaignId) : undefined };
}

export async function createMarketingApproval(tenantId, workspaceId, userId, body) {
  const doc = await DesignMarketingApproval.create({
    ...scope(tenantId, workspaceId),
    title: body.title.trim(),
    description: body.description ?? "",
    subjectType: body.subjectType ?? "general",
    subjectId: body.subjectId ?? "",
    campaignId: body.campaignId,
    status: "pending",
    requestedBy: userId,
  });
  return { ...doc.toJSON(), id: String(doc._id) };
}

export async function reviewMarketingApproval(tenantId, workspaceId, reviewerId, approvalId, body) {
  const doc = await DesignMarketingApproval.findOne({ ...scope(tenantId, workspaceId), _id: approvalId });
  if (!doc) return null;
  doc.status = body.status;
  doc.reviewedBy = reviewerId;
  doc.reviewNote = body.reviewNote ?? "";
  await doc.save();

  if (doc.requestedBy) {
    await createDesignNotification({
      tenantId,
      workspaceId,
      userId: doc.requestedBy,
      type: "approval_reviewed",
      title: `Approval ${body.status}`,
      body: doc.title,
      linkKind: "approval",
      linkId: String(doc._id),
    });
  }

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: reviewerId,
    projectId: doc.projectId,
    type: "approval_reviewed",
    title: `Marketing approval ${body.status}`,
    body: doc.title,
    metadata: { approvalId: String(doc._id) },
  });

  return { ...doc.toJSON(), id: String(doc._id) };
}

export async function createMarketingResource(tenantId, workspaceId, userId, body) {
  const doc = await DesignMarketingResource.create({
    ...scope(tenantId, workspaceId),
    name: body.name.trim(),
    kind: body.kind ?? "other",
    description: body.description ?? "",
    campaignId: body.campaignId,
    fileUrl: body.fileUrl ?? "",
    uploadedBy: userId,
  });
  return { ...doc.toJSON(), id: String(doc._id) };
}

export async function getFinancialTracking(tenantId, workspaceId, campaignId) {
  const { buildFinancialTracking } = await import("./marketingFinancialService.js");
  if (campaignId) return buildFinancialTracking(tenantId, workspaceId, campaignId);
  return buildWorkspaceFinancialOverview(tenantId, workspaceId);
}

export async function createMarketingPlan(tenantId, workspaceId, userId, body) {
  const doc = await DesignMarketingPlan.create({
    ...scope(tenantId, workspaceId),
    title: body.title.trim(),
    status: body.status ?? "draft",
    campaignObjective: body.campaignObjective ?? "",
    targetAudience: body.targetAudience ?? "",
    marketPositioning: body.marketPositioning ?? "",
    brandingDirection: body.brandingDirection ?? "",
    communicationStrategy: body.communicationStrategy ?? "",
    platformsStrategy: body.platformsStrategy ?? "",
    advertisingStrategy: body.advertisingStrategy ?? "",
    contentStrategy: body.contentStrategy ?? "",
    launchPhases: body.launchPhases ?? [],
    budgetPlanning: body.budgetPlanning ?? "",
    plannedBudget: body.plannedBudget ?? 0,
    kpiGoals: body.kpiGoals ?? "",
    deadline: body.deadline ? new Date(body.deadline) : undefined,
    notes: body.notes ?? "",
    linkedCampaignIds: body.linkedCampaignIds ?? [],
    assignedDepartments: body.assignedDepartments ?? [],
    attachments: body.attachments ?? [],
    milestones: body.milestones ?? [],
    createdBy: userId,
    updatedBy: userId,
  });
  return { ...doc.toJSON(), id: String(doc._id), linkedCampaignIds: (doc.linkedCampaignIds ?? []).map(String) };
}

export async function updateMarketingPlan(tenantId, workspaceId, userId, planId, body) {
  const allowed = [
    "title", "status", "campaignObjective", "targetAudience", "marketPositioning",
    "brandingDirection", "communicationStrategy", "platformsStrategy", "advertisingStrategy",
    "contentStrategy", "launchPhases", "budgetPlanning", "plannedBudget", "kpiGoals", "notes",
    "linkedCampaignIds", "assignedDepartments", "attachments", "milestones",
  ];
  const $set = { updatedBy: userId };
  for (const k of allowed) {
    if (body[k] !== undefined) $set[k] = body[k];
  }
  if (body.deadline) $set.deadline = new Date(body.deadline);
  const doc = await DesignMarketingPlan.findOneAndUpdate(
    { ...scope(tenantId, workspaceId), _id: planId },
    { $set },
    { new: true }
  );
  if (!doc) return null;
  return { ...doc.toJSON(), id: String(doc._id), linkedCampaignIds: (doc.linkedCampaignIds ?? []).map(String) };
}

export async function duplicateMarketingPlan(tenantId, workspaceId, userId, planId) {
  const src = await DesignMarketingPlan.findOne({ ...scope(tenantId, workspaceId), _id: planId }).lean();
  if (!src) return null;
  const { _id, createdAt, updatedAt, ...rest } = src;
  const doc = await DesignMarketingPlan.create({
    ...rest,
    title: `${src.title} (copy)`,
    status: "draft",
    createdBy: userId,
    updatedBy: userId,
  });
  return { ...doc.toJSON(), id: String(doc._id) };
}

export async function archiveMarketingPlan(tenantId, workspaceId, planId) {
  const doc = await DesignMarketingPlan.findOneAndUpdate(
    { ...scope(tenantId, workspaceId), _id: planId },
    { $set: { status: "archived" } },
    { new: true }
  );
  if (!doc) return null;
  return { ...doc.toJSON(), id: String(doc._id) };
}

export async function submitLaunchApprovalWorkflow(tenantId, workspaceId, userId, campaignId, body) {
  const steps = [
    { subjectType: "strategy", title: `Strategy approval — ${body.campaignName ?? "campaign"}` },
    { subjectType: "budget", title: `Budget approval — ${body.campaignName ?? "campaign"}` },
    { subjectType: "creative", title: `Assets approval — ${body.campaignName ?? "campaign"}` },
    { subjectType: "launch", title: `Launch approval — ${body.campaignName ?? "campaign"}` },
  ];
  const created = [];
  for (const step of steps) {
    const existing = await DesignMarketingApproval.findOne({
      ...scope(tenantId, workspaceId),
      campaignId,
      subjectType: step.subjectType,
      status: "pending",
    });
    if (!existing) {
      const doc = await DesignMarketingApproval.create({
        ...scope(tenantId, workspaceId),
        campaignId,
        ...step,
        description: body.description ?? "Pre-launch validation workflow",
        status: "pending",
        requestedBy: userId,
      });
      created.push(doc);
    }
  }
  await notifyRoleUsers({
    tenantId,
    workspaceId,
    roles: ["owner", "admin", "manager"],
    type: "launch_workflow",
    title: "Launch approval workflow started",
    body: body.campaignName ?? "Campaign",
    linkKind: "approvals",
    linkId: String(campaignId),
  });
  return created.map((d) => ({ ...d.toJSON(), id: String(d._id) }));
}

/** Unified content calendar: scheduled posts + marketing calendar events. */
export async function getMarketingContentCalendar(tenantId, workspaceId, { from, to } = {}) {
  const s = scope(tenantId, workspaceId);
  const rangeStart = from ? new Date(from) : new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
  const rangeEnd = to ? new Date(to) : new Date(rangeStart);
  rangeEnd.setMonth(rangeEnd.getMonth() + 3);

  const [posts, events, campaigns] = await Promise.all([
    DesignContentPost.find({
      ...s,
      scheduledAt: { $gte: rangeStart, $lte: rangeEnd },
    })
      .sort({ scheduledAt: 1 })
      .lean(),
    DesignCalendarEvent.find({
      ...s,
      $or: [{ audience: "marketing" }, { audience: "all" }],
      startAt: { $gte: rangeStart, $lte: rangeEnd },
    })
      .sort({ startAt: 1 })
      .lean(),
    DesignCampaign.find(s).select("name projectId").lean(),
  ]);
  const campaignById = Object.fromEntries(campaigns.map((c) => [String(c._id), c]));

  const contentItems = posts.map((p) => ({
    kind: "content_post",
    id: String(p._id),
    title: p.title,
    platform: p.platform,
    contentType: p.contentType,
    scheduledAt: p.scheduledAt,
    startAt: p.scheduledAt,
    endAt: p.scheduledAt,
    workflowStatus: p.workflowStatus,
    approvalStatus: p.approvalStatus,
    status: p.status,
    campaignId: p.campaignId ? String(p.campaignId) : undefined,
    campaignName: p.campaignId ? campaignById[String(p.campaignId)]?.name : undefined,
    projectId: p.projectId ? String(p.projectId) : undefined,
    caption: p.caption,
    comments: p.comments ?? [],
    assetIds: (p.assetIds ?? []).map(String),
  }));

  const calendarItems = events.map((e) => ({
    kind: "calendar_event",
    id: String(e._id),
    title: e.title,
    platform: e.platform ?? "",
    contentType: e.eventType ?? "event",
    scheduledAt: e.startAt,
    startAt: e.startAt,
    endAt: e.endAt,
    workflowStatus: e.status ?? "scheduled",
    approvalStatus: e.approvalStatus ?? "pending",
    status: e.status,
    campaignId: e.campaignId ? String(e.campaignId) : undefined,
    campaignName: e.campaignId ? campaignById[String(e.campaignId)]?.name : undefined,
    description: e.description,
    comments: e.comments ?? [],
  }));

  return {
    range: { from: rangeStart.toISOString(), to: rangeEnd.toISOString() },
    items: [...contentItems, ...calendarItems].sort(
      (a, b) => new Date(a.startAt) - new Date(b.startAt)
    ),
    counts: { posts: contentItems.length, events: calendarItems.length },
  };
}

export async function marketingCreateContentPost(tenantId, workspaceId, userId, body) {
  const post = await createScheduledPost(tenantId, workspaceId, userId, {
    ...body,
    createdByRole: "marketing",
  });
  const calTitle = `${body.contentType ?? "post"} · ${body.platform ?? "Social"} — ${body.title}`;
  await DesignCalendarEvent.create({
    tenantId,
    workspaceId,
    title: calTitle,
    description: body.caption ?? "",
    startAt: new Date(body.scheduledAt),
    endAt: new Date(body.scheduledAt),
    eventType: body.contentType ?? "content",
    audience: "marketing",
    campaignId: body.campaignId,
    platform: body.platform,
    status: "scheduled",
    createdBy: userId,
    metadata: { contentPostId: post.id },
  });
  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId: body.projectId,
    type: "marketing_content_scheduled",
    title: calTitle,
    body: body.caption ?? "",
    metadata: { contentPostId: post.id, campaignId: body.campaignId, platform: body.platform },
  });
  await notifyRoleUsers({
    tenantId,
    workspaceId,
    roles: ["manager", "member"],
    type: "content_scheduled",
    title: "Content scheduled",
    body: calTitle,
    linkKind: "content-calendar",
    linkId: post.id,
  });
  if (body.projectId) {
    const at = new Date(body.scheduledAt);
    await upsertProjectTimelineEvent({
      tenantId,
      workspaceId,
      projectId: body.projectId,
      title: calTitle,
      startAt: at,
      endAt: at,
      createdBy: userId,
    });
  }
  return post;
}

export async function marketingCreateCreativeRequest(tenantId, workspaceId, userId, body) {
  let projectId = body.projectId;
  if (!projectId && body.campaignId) {
    const camp = await DesignCampaign.findOne({ ...scope(tenantId, workspaceId), _id: body.campaignId })
      .select("projectId name")
      .lean();
    projectId = camp?.projectId ? String(camp.projectId) : undefined;
  }
  const request = await smCreateCreativeRequest(tenantId, workspaceId, userId, {
    ...body,
    projectId,
    requestedByRole: "marketing",
  });
  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId,
    type: "marketing_creative_request",
    title: body.title ?? "Creative request",
    body: body.description ?? "",
    metadata: { creativeRequestId: request.id, campaignId: body.campaignId, priority: body.priority },
  });
  await notifyRoleUsers({
    tenantId,
    workspaceId,
    roles: ["manager", "member"],
    type: "creative_request",
    title: "Creative request from marketing",
    body: body.title ?? "New brief for design",
    linkKind: "creative-requests",
    linkId: request.id,
  });
  if (projectId) {
    const dl = body.deadline ? new Date(body.deadline) : new Date();
    await upsertProjectTimelineEvent({
      tenantId,
      workspaceId,
      projectId,
      title: `Creative: ${body.title ?? "Request"}`,
      startAt: dl,
      endAt: dl,
      createdBy: userId,
    });
  }
  return request;
}

export { getBudgetOverview, reviewBudgetRequest, marketingUpdateCampaignBudget, generateAutoReport };
