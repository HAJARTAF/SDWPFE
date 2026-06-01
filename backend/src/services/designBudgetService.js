import { DesignCampaign } from "../models/DesignCampaign.js";
import { DesignPlatformBudgetAllocation } from "../models/DesignPlatformBudgetAllocation.js";
import { DesignContentPromotion } from "../models/DesignContentPromotion.js";
import { DesignSpendingRecord } from "../models/DesignSpendingRecord.js";
import { DesignBudgetRequest } from "../models/DesignBudgetRequest.js";
import { DesignNotification } from "../models/DesignNotification.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import {
  syncDepartmentSpending,
  syncCampaignDepartmentSpentTotals,
  categoryToDepartment,
} from "./marketingFinancialService.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export const PLATFORM_BUDGET_KEYS = [
  { key: "instagram_post", label: "Instagram Posts" },
  { key: "instagram_reels", label: "Instagram Reels" },
  { key: "instagram_stories", label: "Instagram Stories" },
  { key: "tiktok_videos", label: "TikTok Videos" },
  { key: "facebook_ads", label: "Facebook Ads" },
  { key: "linkedin_campaigns", label: "LinkedIn Campaigns" },
  { key: "youtube_shorts", label: "YouTube Shorts" },
  { key: "influencer_promotions", label: "Influencer Promotions" },
  { key: "emergency_reserve", label: "Emergency Reserve" },
];

async function notifySocialManagers({ tenantId, workspaceId, type, title, body, linkKind, linkId }) {
  const accesses = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    workspaceRole: { $in: ["teacher", "owner", "admin"] },
  }).lean();
  for (const a of accesses) {
    await DesignNotification.create({
      tenantId,
      workspaceId,
      userId: a.userId,
      type,
      title,
      body,
      linkKind: linkKind ?? "",
      linkId: linkId ?? "",
    });
  }
}

/** Recompute socialMediaSpent & socialMediaReserved for a campaign. */
export async function syncCampaignBudgetTotals(tenantId, workspaceId, campaignId) {
  const campaign = await DesignCampaign.findOne({ ...scope(tenantId, workspaceId), _id: campaignId });
  if (!campaign) return null;

  const [completedSpend, platformAllocs, promotions] = await Promise.all([
    DesignSpendingRecord.aggregate([
      { $match: { tenantId, workspaceId, campaignId, status: "completed" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    DesignPlatformBudgetAllocation.find({ tenantId, workspaceId, campaignId }).lean(),
    DesignContentPromotion.find({ tenantId, workspaceId, campaignId }).lean(),
  ]);

  const spent = completedSpend[0]?.total ?? 0;
  const platformReserved = platformAllocs.reduce((s, a) => s + (a.allocatedAmount || 0), 0);
  const postReserved = promotions.reduce((s, p) => s + (p.allocatedBudget || 0), 0);
  const pendingSpend = await DesignSpendingRecord.aggregate([
    {
      $match: {
        tenantId,
        workspaceId,
        campaignId,
        status: { $in: ["scheduled", "pending_approval"] },
      },
    },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  const reserved = platformReserved + postReserved + (pendingSpend[0]?.total ?? 0);

  campaign.socialMediaSpent = spent;
  campaign.socialMediaReserved = reserved;
  campaign.spent = spent;
  await campaign.save();

  const allocated = campaign.socialMediaAllocated || 0;
  const remaining = allocated - spent;
  if (allocated > 0 && remaining < allocated * 0.1 && remaining >= 0) {
    await notifySocialManagers({
      tenantId,
      workspaceId,
      type: "budget_alert",
      title: "Low social media budget",
      body: `${campaign.name}: only $${remaining.toLocaleString()} remaining`,
      linkKind: "campaign",
      linkId: String(campaign._id),
    });
  }
  if (spent > allocated && allocated > 0) {
    await notifySocialManagers({
      tenantId,
      workspaceId,
      type: "overspending_alert",
      title: "Overspending alert",
      body: `${campaign.name} exceeded allocated social budget`,
      linkKind: "campaign",
      linkId: String(campaign._id),
    });
  }

  await syncDepartmentSpending(tenantId, workspaceId, campaignId);
  await syncCampaignDepartmentSpentTotals(tenantId, workspaceId, campaignId);
  return campaign;
}

export function mapCampaignBudget(c) {
  const allocated = c.socialMediaAllocated ?? 0;
  const spent = c.socialMediaSpent ?? 0;
  const reserved = c.socialMediaReserved ?? 0;
  return {
    ...c,
    id: String(c._id),
    totalBudget: c.budget ?? 0,
    socialMediaAllocated: allocated,
    socialMediaSpent: spent,
    socialMediaReserved: reserved,
    socialMediaRemaining: Math.max(0, allocated - spent),
    socialMediaAvailable: Math.max(0, allocated - spent - reserved),
  };
}

export async function getBudgetOverview(tenantId, workspaceId, campaignId) {
  const s = scope(tenantId, workspaceId);
  const campaignFilter = campaignId ? { ...s, _id: campaignId } : s;
  const campaigns = await DesignCampaign.find(campaignFilter).sort({ updatedAt: -1 }).lean();
  const ids = campaigns.map((c) => c._id);

  const [platformAllocs, promotions, spending, requests] = await Promise.all([
    DesignPlatformBudgetAllocation.find({ tenantId, workspaceId, campaignId: { $in: ids } }).lean(),
    DesignContentPromotion.find({ tenantId, workspaceId, campaignId: { $in: ids } }).lean(),
    DesignSpendingRecord.find({ tenantId, workspaceId, campaignId: { $in: ids } })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    DesignBudgetRequest.find({ tenantId, workspaceId, campaignId: { $in: ids } })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const mappedCampaigns = campaigns.map(mapCampaignBudget);
  const totalAllocated = mappedCampaigns.reduce((s, c) => s + c.socialMediaAllocated, 0);
  const totalSpent = mappedCampaigns.reduce((s, c) => s + c.socialMediaSpent, 0);
  const totalRemaining = mappedCampaigns.reduce((s, c) => s + c.socialMediaRemaining, 0);
  const pendingExpenses = spending
    .filter((r) => r.status !== "completed")
    .reduce((s, r) => s + r.amount, 0);
  const approvedSpending = spending
    .filter((r) => r.status === "completed")
    .reduce((s, r) => s + r.amount, 0);

  const spendingByPlatform = {};
  for (const a of platformAllocs) {
    spendingByPlatform[a.label] = (spendingByPlatform[a.label] || 0) + (a.spentAmount || 0);
  }

  return {
    summary: {
      totalAllocated,
      totalSpent,
      totalRemaining,
      pendingExpenses,
      approvedSpending,
      openRequests: requests.filter((r) => r.status === "pending").length,
    },
    campaigns: mappedCampaigns,
    platformAllocations: platformAllocs.map((a) => ({
      ...a,
      id: String(a._id),
      campaignId: String(a.campaignId),
    })),
    promotions: promotions.map((p) => ({
      ...p,
      id: String(p._id),
      postId: String(p.postId),
      campaignId: p.campaignId ? String(p.campaignId) : undefined,
    })),
    spendingRecords: spending.map((r) => ({
      ...r,
      id: String(r._id),
      campaignId: String(r.campaignId),
    })),
    budgetRequests: requests.map((r) => ({
      ...r,
      id: String(r._id),
      campaignId: String(r.campaignId),
      requestedBy: String(r.requestedBy),
    })),
    spendingByPlatform: Object.entries(spendingByPlatform).map(([platform, amount]) => ({
      platform,
      amount,
    })),
    platformKeys: PLATFORM_BUDGET_KEYS,
  };
}

export async function marketingCreateCampaign(tenantId, workspaceId, userId, body) {
  const doc = await DesignCampaign.create({
    ...scope(tenantId, workspaceId),
    name: body.name.trim(),
    description: body.description ?? "",
    campaignType: body.campaignType ?? "social_media",
    goal: body.goal ?? body.objective ?? body.objectives ?? "",
    objectives: body.objectives ?? body.goal ?? "",
    targetAudience: body.targetAudience ?? "",
    strategyNotes: body.strategyNotes ?? "",
    status: body.status ?? "active",
    platforms: body.platforms ?? [],
    startDate: body.startDate ? new Date(body.startDate) : undefined,
    endDate: body.endDate ? new Date(body.endDate) : undefined,
    launchDate: body.launchDate ? new Date(body.launchDate) : undefined,
    deadline: body.deadline ? new Date(body.deadline) : undefined,
    budget: body.budget ?? body.totalBudget ?? 0,
    estimatedRoi: body.estimatedRoi ?? 0,
    socialMediaAllocated: body.socialMediaAllocated ?? 0,
    assignedTeamRoles: body.assignedTeamRoles ?? [],
    attachments: body.attachments ?? [],
    allocatedBy: userId,
    allocatedAt: body.socialMediaAllocated ? new Date() : undefined,
    ownerId: userId,
  });

  if (doc.socialMediaAllocated > 0) {
    await notifySocialManagers({
      tenantId,
      workspaceId,
      type: "budget_allocated",
      title: "New social media budget",
      body: `${doc.name}: $${doc.socialMediaAllocated.toLocaleString()} allocated`,
      linkKind: "campaign",
      linkId: String(doc._id),
    });
  }

  return mapCampaignBudget(doc.toJSON());
}

export async function marketingUpdateCampaignBudget(tenantId, workspaceId, userId, campaignId, body) {
  const c = await DesignCampaign.findOne({ ...scope(tenantId, workspaceId), _id: campaignId });
  if (!c) return null;

  const prevAlloc = c.socialMediaAllocated ?? 0;
  if (body.budget !== undefined || body.totalBudget !== undefined) {
    c.budget = body.budget ?? body.totalBudget;
  }
  if (body.socialMediaAllocated !== undefined) {
    c.socialMediaAllocated = body.socialMediaAllocated;
    c.allocatedBy = userId;
    c.allocatedAt = new Date();
  }
  if (body.name) c.name = body.name.trim();
  if (body.goal !== undefined) c.goal = body.goal;
  if (body.status) c.status = body.status;
  await c.save();
  await syncCampaignBudgetTotals(tenantId, workspaceId, campaignId);

  if (body.socialMediaAllocated !== undefined && body.socialMediaAllocated !== prevAlloc) {
    await notifySocialManagers({
      tenantId,
      workspaceId,
      type: "budget_allocated",
      title: "Budget allocation updated",
      body: `${c.name}: $${c.socialMediaAllocated.toLocaleString()} for social media`,
      linkKind: "campaign",
      linkId: String(c._id),
    });
  }

  return mapCampaignBudget((await DesignCampaign.findById(campaignId)).toJSON());
}

export async function upsertPlatformAllocation(tenantId, workspaceId, userId, body) {
  const campaign = await DesignCampaign.findOne({
    ...scope(tenantId, workspaceId),
    _id: body.campaignId,
  });
  if (!campaign) return null;

  const totalPlatform = await DesignPlatformBudgetAllocation.aggregate([
    {
      $match: {
        tenantId,
        workspaceId,
        campaignId: campaign._id,
        ...(body.id ? { _id: { $ne: body.id } } : {}),
      },
    },
    { $group: { _id: null, total: { $sum: "$allocatedAmount" } } },
  ]);
  const otherTotal = totalPlatform[0]?.total ?? 0;
  const newAmount = body.allocatedAmount ?? 0;
  if (otherTotal + newAmount > (campaign.socialMediaAllocated || 0)) {
    const err = new Error("Platform allocations exceed social media budget");
    err.statusCode = 400;
    throw err;
  }

  let doc;
  if (body.id) {
    doc = await DesignPlatformBudgetAllocation.findOneAndUpdate(
      { _id: body.id, ...scope(tenantId, workspaceId) },
      {
        $set: {
          platformKey: body.platformKey,
          label: body.label,
          allocatedAmount: newAmount,
          estimatedPerformance: body.estimatedPerformance ?? "",
          status: body.status ?? "active",
        },
      },
      { new: true }
    );
  } else {
    doc = await DesignPlatformBudgetAllocation.create({
      ...scope(tenantId, workspaceId),
      campaignId: body.campaignId,
      platformKey: body.platformKey,
      label: body.label,
      allocatedAmount: newAmount,
      spentAmount: 0,
      estimatedPerformance: body.estimatedPerformance ?? "",
      status: body.status ?? "planned",
      createdBy: userId,
    });
  }

  await syncCampaignBudgetTotals(tenantId, workspaceId, body.campaignId);
  return { ...doc.toJSON(), id: String(doc._id), campaignId: String(doc.campaignId) };
}

export async function saveContentPromotion(tenantId, workspaceId, userId, postId, body) {
  const promotion = await DesignContentPromotion.findOneAndUpdate(
    { postId, ...scope(tenantId, workspaceId) },
    {
      $set: {
        campaignId: body.campaignId,
        allocatedBudget: body.allocatedBudget ?? 0,
        adSpend: body.adSpend ?? 0,
        promotionCost: body.promotionCost ?? 0,
        collaborationCost: body.collaborationCost ?? 0,
        roiEstimate: body.roiEstimate ?? 0,
        breakdown: body.breakdown ?? [],
        updatedBy: userId,
      },
    },
    { upsert: true, new: true }
  );

  const total =
    (promotion.adSpend || 0) +
    (promotion.promotionCost || 0) +
    (promotion.collaborationCost || 0);
  if (total > 0 && promotion.campaignId) {
    await DesignSpendingRecord.create({
      ...scope(tenantId, workspaceId),
      campaignId: promotion.campaignId,
      postId,
      promotionId: promotion._id,
      amount: total,
      category: "promotion",
      status: body.spendingStatus ?? "scheduled",
      description: `Post promotion: ${postId}`,
      recordedBy: userId,
    });
    await syncCampaignBudgetTotals(tenantId, workspaceId, promotion.campaignId);
  }

  return { ...promotion.toJSON(), id: String(promotion._id), postId: String(promotion.postId) };
}

export async function createBudgetRequest(tenantId, workspaceId, userId, body) {
  const req = await DesignBudgetRequest.create({
    ...scope(tenantId, workspaceId),
    campaignId: body.campaignId,
    requestedBy: userId,
    requestedAmount: body.requestedAmount,
    reason: body.reason,
    urgency: body.urgency ?? "medium",
    expectedOutcome: body.expectedOutcome ?? "",
  });
  return { ...req.toJSON(), id: String(req._id) };
}

export async function reviewBudgetRequest(tenantId, workspaceId, reviewerId, requestId, body) {
  const req = await DesignBudgetRequest.findOne({ ...scope(tenantId, workspaceId), _id: requestId });
  if (!req) return null;

  req.status = body.status;
  req.reviewedBy = reviewerId;
  req.reviewNote = body.reviewNote ?? "";
  if (body.status === "approved" || body.status === "modified") {
    const add = body.approvedAmount ?? req.requestedAmount;
    req.approvedAmount = add;
    const campaign = await DesignCampaign.findById(req.campaignId);
    if (campaign) {
      campaign.socialMediaAllocated = (campaign.socialMediaAllocated || 0) + add;
      campaign.allocatedBy = reviewerId;
      campaign.allocatedAt = new Date();
      await campaign.save();
      await notifySocialManagers({
        tenantId,
        workspaceId,
        type: "budget_request_approved",
        title: "Budget request approved",
        body: `+$${add.toLocaleString()} for ${campaign.name}`,
        linkKind: "campaign",
        linkId: String(campaign._id),
      });
    }
  } else if (body.status === "rejected") {
    await DesignNotification.create({
      tenantId,
      workspaceId,
      userId: req.requestedBy,
      type: "budget_request_rejected",
      title: "Budget request rejected",
      body: req.reviewNote || req.reason,
      linkKind: "budget_request",
      linkId: String(req._id),
    });
  }
  await req.save();
  return { ...req.toJSON(), id: String(req._id) };
}

export async function recordSpending(tenantId, workspaceId, userId, body) {
  const category = body.category ?? "ads";
  const doc = await DesignSpendingRecord.create({
    ...scope(tenantId, workspaceId),
    campaignId: body.campaignId,
    postId: body.postId,
    platformAllocationId: body.platformAllocationId,
    amount: body.amount,
    departmentKey: body.departmentKey ?? categoryToDepartment(category),
    category,
    status: body.status ?? "completed",
    description: body.description ?? "",
    recordedBy: userId,
  });

  if (body.platformAllocationId && body.status === "completed") {
    await DesignPlatformBudgetAllocation.updateOne(
      { _id: body.platformAllocationId },
      { $inc: { spentAmount: body.amount } }
    );
  }

  await syncCampaignBudgetTotals(tenantId, workspaceId, body.campaignId);
  await syncDepartmentSpending(tenantId, workspaceId, body.campaignId);
  await syncCampaignDepartmentSpentTotals(tenantId, workspaceId, body.campaignId);
  return { ...doc.toJSON(), id: String(doc._id) };
}
