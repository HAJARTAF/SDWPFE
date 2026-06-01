import { DesignProject } from "../models/DesignProject.js";
import { DesignList } from "../models/DesignList.js";
import { DesignTask } from "../models/DesignTask.js";
import { DesignContentPost } from "../models/DesignContentPost.js";
import { DesignCampaign } from "../models/DesignCampaign.js";
import { DesignAsset } from "../models/DesignAsset.js";
import { DesignCreativeRequest } from "../models/DesignCreativeRequest.js";
import { DesignCalendarEvent } from "../models/DesignCalendarEvent.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";
import { getBudgetOverview, mapCampaignBudget } from "./designBudgetService.js";
import { createDesignNotification, recordDesignActivity } from "./designSyncService.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

function mapPost(p) {
  const ws = p.workflowStatus ?? legacyWorkflowFromStatus(p.status);
  const rawId = p.id ?? p._id;
  return {
    ...p,
    id: rawId != null ? String(rawId) : undefined,
    campaignId: p.campaignId ? String(p.campaignId) : undefined,
    assignedDesignerId: p.assignedDesignerId ? String(p.assignedDesignerId) : undefined,
    workflowStatus: ws,
  };
}

function legacyWorkflowFromStatus(status) {
  if (status === "published") return "published";
  if (status === "scheduled") return "scheduled";
  if (status === "cancelled") return "cancelled";
  return "draft";
}

function syncPublishStatus(workflowStatus) {
  if (workflowStatus === "published") return "published";
  if (workflowStatus === "scheduled" || workflowStatus === "approved") return "scheduled";
  if (workflowStatus === "cancelled") return "cancelled";
  return "draft";
}

async function loadDesigners(tenantId, workspaceId) {
  const accesses = await UserWorkspaceAccess.find({ tenantId, workspaceId, workspaceRole: "member" })
    .populate("userId", "name email")
    .lean();
  return accesses
    .filter((a) => a.userId)
    .map((a) => ({
      userId: String(a.userId._id),
      name: a.userId.name,
      email: a.userId.email,
    }));
}

async function notifyUser({ tenantId, workspaceId, userId, type, title, body, linkKind, linkId }) {
  return createDesignNotification({ tenantId, workspaceId, userId, type, title, body, linkKind, linkId });
}

/** Sync creative request → designer kanban task. */
export async function syncCreativeRequestToDesignerTask({
  tenantId,
  workspaceId,
  request,
  createdBy,
}) {
  let project = await DesignProject.findOne({ ...scope(tenantId, workspaceId), archived: false }).sort({ createdAt: 1 });
  if (!project) return request;

  let list = await DesignList.findOne({
    tenantId,
    workspaceId,
    projectId: project._id,
    statusGroup: "todo",
  });
  if (!list) {
    list = await DesignList.create({
      tenantId,
      workspaceId,
      projectId: project._id,
      name: "Brief",
      statusGroup: "todo",
      order: 0,
    });
  }

  const assigneeIds = request.assignedDesignerId ? [request.assignedDesignerId] : [];
  const title = `[Creative] ${request.title}`;

  if (request.designTaskId) {
    await DesignTask.updateOne(
      { _id: request.designTaskId },
      {
        $set: {
          title,
          description: request.description,
          dueDate: request.deadline,
          priority: request.priority,
          assigneeIds,
          platform: request.platform,
          dimensions: request.dimensions,
          creativeRequestId: request._id,
          source: "social_media",
          taskCategory: "instagram_post",
          workflowStatus: "pending",
        },
      }
    );
    return request;
  }

  const maxOrder = await DesignTask.findOne({ listId: list._id }).sort({ order: -1 }).select("order").lean();
  const task = await DesignTask.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    listId: list._id,
    title,
    description: request.description,
    status: "todo",
    taskType: "design",
    taskCategory: "instagram_post",
    workflowStatus: "pending",
    priority: request.priority,
    dueDate: request.deadline,
    assigneeIds,
    platform: request.platform,
    dimensions: request.dimensions,
    source: "social_media",
    creativeRequestId: request._id,
    campaignId: request.campaignId,
    assignedBy: createdBy,
    createdBy,
  });

  request.designTaskId = task._id;
  await request.save();

  if (request.assignedDesignerId) {
    await notifyUser({
      tenantId,
      workspaceId,
      userId: request.assignedDesignerId,
      type: "creative_request",
      title: "New creative request",
      body: request.title,
      linkKind: "creative_request",
      linkId: String(request._id),
    });
  }

  return request;
}

export async function getSocialManagerHub(tenantId, workspaceId, userId) {
  const s = scope(tenantId, workspaceId);
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  const weekAhead = new Date(now);
  weekAhead.setDate(weekAhead.getDate() + 7);

  const [
    posts,
    campaigns,
    creativeRequests,
    assets,
    notifications,
    designers,
    events,
  ] = await Promise.all([
    DesignContentPost.find(s).sort({ scheduledAt: 1 }).lean(),
    DesignCampaign.find(s).sort({ updatedAt: -1 }).lean(),
    DesignCreativeRequest.find(s).sort({ updatedAt: -1 }).lean(),
    DesignAsset.find(s).sort({ createdAt: -1 }).limit(50).lean(),
    DesignNotification.find({ ...s, userId, readAt: null }).sort({ createdAt: -1 }).limit(20).lean(),
    loadDesigners(tenantId, workspaceId),
    DesignCalendarEvent.find({ ...s, startAt: { $gte: now } }).sort({ startAt: 1 }).limit(20).lean(),
  ]);

  const mappedPosts = posts.map(mapPost);
  const todayPosts = mappedPosts.filter(
    (p) => p.scheduledAt >= startOfToday && p.scheduledAt <= endOfToday && p.workflowStatus !== "cancelled"
  );
  const upcomingPosts = mappedPosts.filter(
    (p) => p.scheduledAt > endOfToday && p.scheduledAt <= weekAhead && !["published", "cancelled"].includes(p.workflowStatus)
  );
  const delayedPosts = mappedPosts.filter(
    (p) => p.scheduledAt < startOfToday && !["published", "cancelled"].includes(p.workflowStatus)
  );
  const pendingApprovals = mappedPosts.filter(
    (p) => p.workflowStatus === "in_review" || p.approvalStatus === "pending"
  );
  const activeCampaigns = campaigns.filter((c) => c.status === "active");
  const totalSmAllocated = activeCampaigns.reduce((sum, c) => sum + (c.socialMediaAllocated || 0), 0);
  const totalSmSpent = activeCampaigns.reduce((sum, c) => sum + (c.socialMediaSpent || 0), 0);
  const openCreativeRequests = creativeRequests.filter((c) => !["completed", "cancelled"].includes(c.status));

  const budget = await getBudgetOverview(tenantId, workspaceId);

  const engagementSeries = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, i) => ({
    label,
    value: mappedPosts.reduce((s, p) => s + (p.engagement || 0), 0) / 7 + (i % 3) * 120,
  }));

  const platformBreakdown = {};
  for (const p of mappedPosts) {
    platformBreakdown[p.platform] = (platformBreakdown[p.platform] || 0) + 1;
  }

  return {
    stats: {
      todayScheduled: todayPosts.length,
      upcomingWeek: upcomingPosts.length,
      delayed: delayedPosts.length,
      pendingApprovals: pendingApprovals.length,
      activeCampaigns: activeCampaigns.length,
      openCreativeRequests: openCreativeRequests.length,
      unreadNotifications: notifications.length,
      adBudgetTotal: totalSmAllocated,
      adSpent: totalSmSpent,
      socialMediaAllocated: totalSmAllocated,
      socialMediaRemaining: budget.summary.totalRemaining,
      totalEngagement: mappedPosts.reduce((s, p) => s + (p.engagement || 0), 0),
    },
    posts: mappedPosts,
    campaigns: campaigns.map((c) => mapCampaignBudget(c)),
    budget,
    creativeRequests: creativeRequests.map((r) => ({
      ...r,
      id: String(r._id),
      assignedDesignerId: r.assignedDesignerId ? String(r.assignedDesignerId) : undefined,
      designTaskId: r.designTaskId ? String(r.designTaskId) : undefined,
    })),
    assets: assets.map((a) => ({ ...a, id: String(a._id) })),
    notifications: notifications.map((n) => ({ ...n, id: String(n._id) })),
    designers,
    events: events.map((e) => ({ ...e, id: String(e._id) })),
    analytics: {
      engagementSeries,
      platformBreakdown: Object.entries(platformBreakdown).map(([platform, count]) => ({ platform, count })),
      campaignPerformance: activeCampaigns.map((c) => ({
        id: String(c._id),
        name: c.name,
        reach: c.targetReach ?? 0,
        spent: c.spent ?? 0,
        roi: c.roi ?? 0,
      })),
      postingFrequency: mappedPosts.filter((p) => p.workflowStatus === "published").length,
    },
    widgets: {
      todayPosts: todayPosts.slice(0, 6),
      upcomingCampaigns: activeCampaigns.slice(0, 4).map((c) => ({ ...c, id: String(c._id) })),
      pendingDesignRequests: openCreativeRequests.slice(0, 5),
      approvalQueue: pendingApprovals.slice(0, 5),
      recentActivity: [
        ...mappedPosts.slice(-3).map((p) => ({
          type: "post",
          title: p.title,
          at: p.scheduledAt,
          status: p.workflowStatus,
        })),
        ...creativeRequests.slice(-2).map((r) => ({
          type: "creative",
          title: r.title,
          at: r.updatedAt,
          status: r.status,
        })),
      ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 8),
    },
  };
}

export async function createScheduledPost(tenantId, workspaceId, userId, body) {
  const scheduledAt = new Date(body.scheduledAt);
  const workflowStatus = body.workflowStatus ?? "draft";
  const doc = await DesignContentPost.create({
    ...scope(tenantId, workspaceId),
    title: body.title.trim(),
    caption: body.caption ?? body.description ?? "",
    platform: body.platform ?? "Instagram",
    contentType: body.contentType ?? body.postType ?? "instagram_post",
    scheduledAt,
    workflowStatus,
    status: syncPublishStatus(workflowStatus),
    approvalStatus: body.approvalStatus ?? "pending",
    priority: body.priority ?? "medium",
    hashtags: Array.isArray(body.hashtags) ? body.hashtags : [],
    campaignId: body.campaignId || undefined,
    projectId: body.projectId || undefined,
    assignedDesignerId: body.assignedDesignerId || undefined,
    adBudget: body.adBudget ?? 0,
    attachments: body.attachments ?? [],
    notes: body.notes ?? "",
    createdBy: userId,
  });

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId: doc.projectId,
    type: "post_created",
    title: `Post "${doc.title}" created`,
    body: "",
    metadata: { platform: doc.platform, workflowStatus: doc.workflowStatus },
  });

  if (body.assignedDesignerId) {
    await notifyUser({
      tenantId,
      workspaceId,
      userId: body.assignedDesignerId,
      type: "scheduled_post",
      title: "New content assigned",
      body: doc.title,
      linkKind: "post",
      linkId: String(doc._id),
    });
  }

  return mapPost(doc.toObject({ virtuals: true }));
}

export async function updateScheduledPost(tenantId, workspaceId, postId, body) {
  const post = await DesignContentPost.findOne({ ...scope(tenantId, workspaceId), _id: postId });
  if (!post) return null;

  const fields = [
    "title", "caption", "platform", "contentType", "approvalStatus", "priority",
    "hashtags", "notes", "campaignId", "assignedDesignerId", "adBudget", "attachments",
  ];
  for (const f of fields) {
    if (body[f] !== undefined) post[f] = body[f];
  }
  if (body.description !== undefined) post.caption = body.description;
  if (body.scheduledAt !== undefined) post.scheduledAt = new Date(body.scheduledAt);
  if (body.workflowStatus !== undefined) {
    post.workflowStatus = body.workflowStatus;
    post.status = syncPublishStatus(body.workflowStatus);
  }
  await post.save();

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: post.createdBy,
    projectId: post.projectId,
    type: "post_updated",
    title: `Post "${post.title}" updated`,
    body: "",
    metadata: { platform: post.platform, workflowStatus: post.workflowStatus },
  });

  return mapPost(post.toObject({ virtuals: true }));
}

export async function duplicateScheduledPost(tenantId, workspaceId, userId, postId) {
  const src = await DesignContentPost.findOne({ ...scope(tenantId, workspaceId), _id: postId }).lean();
  if (!src) return null;
  const d = new Date(src.scheduledAt);
  d.setDate(d.getDate() + 1);
  const doc = await DesignContentPost.create({
    ...scope(tenantId, workspaceId),
    title: `${src.title} (copy)`,
    caption: src.caption,
    platform: src.platform,
    contentType: src.contentType,
    scheduledAt: d,
    workflowStatus: "draft",
    status: "draft",
    approvalStatus: "pending",
    priority: src.priority,
    hashtags: src.hashtags ?? [],
    campaignId: src.campaignId,
    assignedDesignerId: src.assignedDesignerId,
    adBudget: src.adBudget,
    attachments: src.attachments ?? [],
    notes: src.notes,
    duplicateOf: src._id,
    createdBy: userId,
  });
  return mapPost(doc.toObject({ virtuals: true }));
}

export async function deleteScheduledPost(tenantId, workspaceId, postId) {
  const res = await DesignContentPost.deleteOne({ ...scope(tenantId, workspaceId), _id: postId });
  return res.deletedCount > 0;
}

export async function createCreativeRequest(tenantId, workspaceId, userId, body) {
  const req = await DesignCreativeRequest.create({
    ...scope(tenantId, workspaceId),
    title: body.title.trim(),
    description: body.description ?? "",
    dimensions: body.dimensions ?? "",
    platform: body.platform ?? "Instagram",
    deadline: body.deadline ? new Date(body.deadline) : undefined,
    priority: body.priority ?? "medium",
    projectId: body.projectId || undefined,
    campaignId: body.campaignId || undefined,
    postId: body.postId || undefined,
    assignedDesignerId: body.assignedDesignerId || undefined,
    references: body.references ?? [],
    attachments: body.attachments ?? [],
    createdBy: userId,
  });

  await syncCreativeRequestToDesignerTask({ tenantId, workspaceId, request: req, createdBy: userId });

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    projectId: req.projectId,
    type: "creative_request_created",
    title: `Creative request "${req.title}" created`,
    body: "",
    metadata: { platform: req.platform, priority: req.priority },
  });

  if (body.postId) {
    await DesignContentPost.updateOne(
      { _id: body.postId },
      { $set: { workflowStatus: "waiting_for_design", creativeRequestId: req._id, status: "draft" } }
    );
  }

  return { ...req.toJSON(), id: String(req._id) };
}

export async function updateCreativeRequest(tenantId, workspaceId, id, body) {
  const req = await DesignCreativeRequest.findOne({ ...scope(tenantId, workspaceId), _id: id });
  if (!req) return null;
  const fields = ["title", "description", "dimensions", "platform", "priority", "status", "references", "attachments", "assignedDesignerId"];
  for (const f of fields) {
    if (body[f] !== undefined) req[f] = body[f];
  }
  if (body.deadline !== undefined) req.deadline = body.deadline ? new Date(body.deadline) : null;
  await req.save();
  await syncCreativeRequestToDesignerTask({ tenantId, workspaceId, request: req, createdBy: req.createdBy });

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId: req.createdBy,
    projectId: req.projectId,
    type: "creative_request_updated",
    title: `Creative request "${req.title}" updated`,
    body: "",
    metadata: { status: req.status, priority: req.priority },
  });

  return { ...req.toJSON(), id: String(req._id) };
}

export async function markNotificationsRead(tenantId, workspaceId, userId, ids) {
  const filter = { ...scope(tenantId, workspaceId), userId, readAt: null };
  if (ids?.length) filter._id = { $in: ids };
  await DesignNotification.updateMany(filter, { $set: { readAt: new Date() } });
}
