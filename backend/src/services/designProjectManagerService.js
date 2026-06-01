import { randomUUID } from "crypto";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { DesignProject } from "../models/DesignProject.js";
import { DesignList } from "../models/DesignList.js";
import { DesignTask } from "../models/DesignTask.js";
import { DesignClient } from "../models/DesignClient.js";
import { DesignCampaign } from "../models/DesignCampaign.js";
import { DesignContentPost } from "../models/DesignContentPost.js";
import { DesignCalendarEvent } from "../models/DesignCalendarEvent.js";
import { DesignRevision } from "../models/DesignRevision.js";
import { DesignDeliverable } from "../models/DesignDeliverable.js";
import { DesignProjectActivity } from "../models/DesignProjectActivity.js";
import { DesignProjectComment } from "../models/DesignProjectComment.js";
import { DesignNotification } from "../models/DesignNotification.js";
import { DesignAsset } from "../models/DesignAsset.js";
import { DesignApproval } from "../models/DesignApproval.js";
import { resolveDesignPersona } from "./designAgencyService.js";
import { getDesignBoard, moveDesignTask } from "./designAgencyService.js";
import {
  recordDesignActivity,
  createDesignNotification,
  notifyUsers,
  upsertProjectTimelineEvent,
  upsertTaskDueEvent,
} from "./designSyncService.js";

const PENDING_APPROVAL_STATUSES = ["submitted", "under_review", "changes_requested", "client_review", "revised"];

const PM_KANBAN_LISTS = [
  { name: "Backlog", statusGroup: "todo", order: 0 },
  { name: "Planning", statusGroup: "todo", order: 1 },
  { name: "In Progress", statusGroup: "in_progress", order: 2 },
  { name: "Review", statusGroup: "review", order: 3 },
  { name: "Client Approval", statusGroup: "review", order: 4 },
  { name: "Completed", statusGroup: "done", order: 5 },
];

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

function mapId(doc) {
  if (!doc) return null;
  const raw = doc.toJSON ? doc.toJSON() : doc;
  const id = raw.id ?? raw._id;
  return { ...raw, id: id != null ? String(id) : undefined };
}

function generateProjectCode() {
  const year = new Date().getFullYear();
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  return `PRJ-${year}-${suffix}`;
}

function toObjectId(id) {
  if (id == null || id === "") return undefined;
  const str = String(id);
  if (!mongoose.Types.ObjectId.isValid(str)) return undefined;
  return new mongoose.Types.ObjectId(str);
}

function pickEnum(value, allowed, fallback) {
  if (typeof value === "string" && allowed.includes(value)) return value;
  return fallback;
}

function parseDate(value) {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function safeNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

async function loadWorkspaceMembers(tenantId, workspaceId) {
  const accesses = await UserWorkspaceAccess.find({ tenantId, workspaceId }).lean();
  const userIds = accesses.map((a) => a.userId);
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select("name email").lean()
    : [];
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));
  return accesses.map((a) => ({
    userId: String(a.userId),
    name: byId[String(a.userId)]?.name ?? "Member",
    email: byId[String(a.userId)]?.email ?? "",
    workspaceRole: a.workspaceRole,
    persona: resolveDesignPersona(a.workspaceRole),
  }));
}

async function recordActivity(tenantId, workspaceId, actorId, payload) {
  return recordDesignActivity({ tenantId, workspaceId, actorId, ...payload });
}

async function notifyUser({ tenantId, workspaceId, userId, type, title, body, linkKind, linkId }) {
  return createDesignNotification({ tenantId, workspaceId, userId, type, title, body, linkKind, linkId });
}

async function syncProjectProgress(tenantId, workspaceId, projectId) {
  const tasks = await DesignTask.find({ ...scope(tenantId, workspaceId), projectId }).lean();
  if (!tasks.length) return;
  const done = tasks.filter((t) => t.status === "done").length;
  const progress = Math.round((done / tasks.length) * 100);
  await DesignProject.updateOne(
    { _id: projectId, ...scope(tenantId, workspaceId) },
    { $set: { progress } }
  );
}

function computeTaskVelocitySeries(tasks) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const counts = new Array(7).fill(0);
  for (const t of tasks) {
    if (t.status !== "done" || !t.updatedAt) continue;
    const d = new Date(t.updatedAt);
    counts[d.getDay()] += 1;
  }
  return days.map((label, i) => ({ label, value: counts[i] }));
}

/** PM hub — real MongoDB aggregates only (no demo seed). */
export async function getPmHub(tenantId, workspaceId, userId) {
  const s = scope(tenantId, workspaceId);
  const now = new Date();
  const weekAhead = new Date(now);
  weekAhead.setDate(weekAhead.getDate() + 14);

  const [
    projects,
    tasks,
    campaigns,
    posts,
    events,
    revisions,
    deliverables,
    clients,
    activities,
    notifications,
    members,
  ] = await Promise.all([
    DesignProject.find({ ...s, archived: false }).sort({ updatedAt: -1 }).lean(),
    DesignTask.find(s).lean(),
    DesignCampaign.find(s).lean(),
    DesignContentPost.find(s).sort({ scheduledAt: 1 }).limit(100).lean(),
    DesignCalendarEvent.find({ ...s, startAt: { $gte: now, $lte: weekAhead } })
      .sort({ startAt: 1 })
      .lean(),
    DesignRevision.find(s).sort({ updatedAt: -1 }).lean(),
    DesignDeliverable.find(s).sort({ updatedAt: -1 }).limit(50).lean(),
    DesignClient.find({ ...s, status: { $ne: "archived" } }).sort({ companyName: 1 }).lean(),
    DesignProjectActivity.find(s).sort({ createdAt: -1 }).limit(40).lean(),
    DesignNotification.find({ ...s, userId, readAt: null }).sort({ createdAt: -1 }).limit(30).lean(),
    loadWorkspaceMembers(tenantId, workspaceId),
  ]);

  const projectIds = new Set(projects.map((p) => String(p._id)));
  const workspaceTasks = tasks.filter((t) => projectIds.has(String(t.projectId)));
  const overdueTasks = workspaceTasks.filter(
    (t) => t.dueDate && new Date(t.dueDate) < now && t.status !== "done"
  );
  const blockedTasks = workspaceTasks.filter((t) => t.status === "blocked");
  const delayedProjects = projects.filter(
    (p) => p.dueDate && new Date(p.dueDate) < now && p.status !== "completed"
  );

  const workloadByMember = {};
  for (const m of members) {
    workloadByMember[m.userId] = {
      userId: m.userId,
      name: m.name,
      open: 0,
      overdue: 0,
    };
  }
  for (const t of workspaceTasks) {
    if (t.status === "done") continue;
    for (const aid of t.assigneeIds ?? []) {
      const key = String(aid);
      if (!workloadByMember[key]) continue;
      workloadByMember[key].open += 1;
      if (t.dueDate && new Date(t.dueDate) < now) workloadByMember[key].overdue += 1;
    }
  }

  return {
    stats: {
      activeProjects: projects.filter((p) => p.status === "active").length,
      completedProjects: projects.filter((p) => p.status === "completed").length,
      delayedProjects: delayedProjects.length,
      totalTasks: workspaceTasks.length,
      completedTasks: workspaceTasks.filter((t) => t.status === "done").length,
      overdueTasks: overdueTasks.length,
      blockedTasks: blockedTasks.length,
      pendingApprovals: revisions.filter((r) => r.status === "in_review").length,
      clientCount: clients.length,
      campaignCount: campaigns.length,
      scheduledPosts: posts.filter((p) => p.status === "scheduled" || p.workflowStatus === "scheduled")
        .length,
      teamSize: members.length,
      budgetTotal: projects.reduce((sum, p) => sum + (p.approvedBudget || p.budget || 0), 0),
      budgetEstimated: projects.reduce((sum, p) => sum + (p.estimatedBudget || p.budget || 0), 0),
    },
    projects: projects.map((p) => mapId(p)),
    tasks: workspaceTasks.map((t) => ({
      ...mapId(t),
      projectId: String(t.projectId),
      listId: String(t.listId),
    })),
    campaigns: campaigns.map((c) => mapId(c)),
    posts: posts.map((p) => mapId(p)),
    events: events.map((e) => mapId(e)),
    revisions: revisions.map((r) => mapId(r)),
    deliverables: deliverables.map((d) => mapId(d)),
    clients: clients.map((c) => mapId(c)),
    activities: activities.map((a) => mapId(a)),
    notifications: notifications.map((n) => mapId(n)),
    members,
    workload: Object.values(workloadByMember),
    charts: {
      taskVelocity: computeTaskVelocitySeries(workspaceTasks),
      projectStatus: ["planning", "active", "review", "completed"].map((status) => ({
        label: status,
        value: projects.filter((p) => p.status === status).length,
      })),
      workload: Object.values(workloadByMember).map((w) => ({
        label: w.name.split(" ")[0] || w.name,
        value: w.open,
      })),
    },
  };
}

export async function listPmProjects(tenantId, workspaceId) {
  return listPmProjectsWithStats(tenantId, workspaceId);
}

/** Project cards with task counts, pending approvals, team names, last activity. */
export async function listPmProjectsWithStats(tenantId, workspaceId) {
  const s = scope(tenantId, workspaceId);
  const projects = await DesignProject.find({ ...s, archived: false }).sort({ updatedAt: -1 }).lean();
  if (!projects.length) return [];

  const projectIds = projects.map((p) => p._id);
  const [tasks, approvals, lastActivities, members] = await Promise.all([
    DesignTask.find({ ...s, projectId: { $in: projectIds } }).lean(),
    DesignApproval.find({ ...s, projectId: { $in: projectIds } }).lean(),
    DesignProjectActivity.aggregate([
      { $match: { ...s, projectId: { $in: projectIds } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$projectId",
          lastAt: { $first: "$createdAt" },
          lastTitle: { $first: "$title" },
        },
      },
    ]),
    loadWorkspaceMembers(tenantId, workspaceId),
  ]);

  const memberById = Object.fromEntries(members.map((m) => [m.userId, m]));
  const activityByProject = Object.fromEntries(
    lastActivities.map((a) => [
      String(a._id),
      { lastAt: a.lastAt, lastTitle: a.lastTitle },
    ])
  );

  return projects.map((p) => {
    const pid = String(p._id);
    const pTasks = tasks.filter((t) => String(t.projectId) === pid);
    const done = pTasks.filter((t) => t.status === "done").length;
    const pendingApprovals = approvals.filter(
      (a) => String(a.projectId) === pid && PENDING_APPROVAL_STATUSES.includes(a.status)
    ).length;
    const resolveName = (id) => (id ? memberById[String(id)]?.name : undefined);

    return {
      ...mapId(p),
      stats: {
        taskTotal: pTasks.length,
        taskDone: done,
        pendingApprovals,
        lastActivityAt: activityByProject[pid]?.lastAt,
        lastActivityTitle: activityByProject[pid]?.lastTitle,
      },
      team: {
        projectManagerName: resolveName(p.projectManagerId),
        marketingManagerName: resolveName(p.marketingManagerId),
        socialMediaManagerName: resolveName(p.socialMediaManagerId),
        designerNames: (p.graphicDesignerIds ?? [])
          .map((id) => resolveName(id))
          .filter(Boolean),
      },
    };
  });
}

export async function getPmProject(tenantId, workspaceId, projectId) {
  return getPmProjectReview(tenantId, workspaceId, projectId);
}

/** Full project review payload for PM dashboard. */
export async function getPmProjectReview(tenantId, workspaceId, projectId) {
  const s = scope(tenantId, workspaceId);
  const project = await DesignProject.findOne({
    ...s,
    _id: projectId,
    archived: false,
  }).lean();
  if (!project) return null;

  const pid = project._id;
  const [
    client,
    tasks,
    comments,
    activities,
    deliverables,
    assets,
    approvals,
    members,
    lists,
  ] = await Promise.all([
    project.clientId ? DesignClient.findById(project.clientId).lean() : null,
    DesignTask.find({ ...s, projectId: pid }).sort({ order: 1, updatedAt: -1 }).lean(),
    DesignProjectComment.find({ ...s, projectId: pid }).sort({ createdAt: -1 }).lean(),
    DesignProjectActivity.find({ ...s, projectId: pid }).sort({ createdAt: -1 }).limit(120).lean(),
    DesignDeliverable.find({ ...s, projectId: pid }).sort({ updatedAt: -1 }).lean(),
    DesignAsset.find({ ...s, projectId: pid }).sort({ updatedAt: -1 }).lean(),
    DesignApproval.find({ ...s, projectId: pid }).sort({ updatedAt: -1 }).lean(),
    loadWorkspaceMembers(tenantId, workspaceId),
    DesignList.find({ ...s, projectId: pid }).sort({ order: 1 }).lean(),
  ]);

  const userIdSet = new Set();
  for (const m of members) userIdSet.add(m.userId);
  for (const t of tasks) {
    for (const aid of t.assigneeIds ?? []) userIdSet.add(String(aid));
    if (t.createdBy) userIdSet.add(String(t.createdBy));
  }
  for (const c of comments) {
    if (c.authorId) userIdSet.add(String(c.authorId));
  }
  [
    project.projectManagerId,
    project.marketingManagerId,
    project.socialMediaManagerId,
    ...(project.graphicDesignerIds ?? []),
  ].forEach((id) => id && userIdSet.add(String(id)));

  const users = userIdSet.size
    ? await User.find({ _id: { $in: [...userIdSet] } }).select("name email").lean()
    : [];
  const userById = Object.fromEntries(users.map((u) => [String(u._id), u]));
  const memberById = Object.fromEntries(members.map((m) => [m.userId, m]));

  const nameOf = (id) => {
    if (!id) return "Unassigned";
    return userById[String(id)]?.name ?? memberById[String(id)]?.name ?? "Member";
  };

  const enrichTask = (t) => ({
    ...mapId(t),
    projectId: String(t.projectId),
    listId: String(t.listId),
    assigneeNames: (t.assigneeIds ?? []).map((id) => nameOf(id)),
    createdByName: nameOf(t.createdBy),
  });

  const enrichedTasks = tasks.map(enrichTask);
  const marketingId = project.marketingManagerId ? String(project.marketingManagerId) : null;
  const socialId = project.socialMediaManagerId ? String(project.socialMediaManagerId) : null;
  const designerIds = new Set((project.graphicDesignerIds ?? []).map(String));

  const tasksByRole = {
    marketing_manager: {
      label: "Marketing Manager",
      leadName: nameOf(project.marketingManagerId),
      tasks: [],
    },
    social_media_manager: {
      label: "Social Media Manager",
      leadName: nameOf(project.socialMediaManagerId),
      tasks: [],
    },
    graphic_designers: {
      label: "Graphic Designers",
      leadName:
        (project.graphicDesignerIds ?? []).map((id) => nameOf(id)).filter(Boolean).join(", ") ||
        "—",
      tasks: [],
    },
    other: { label: "Other / Unassigned", leadName: "—", tasks: [] },
  };

  for (const t of enrichedTasks) {
    const assignees = t.assigneeIds ?? [];
    let bucket = "other";
    if (marketingId && assignees.some((id) => String(id) === marketingId)) bucket = "marketing_manager";
    else if (socialId && assignees.some((id) => String(id) === socialId)) bucket = "social_media_manager";
    else if (assignees.some((id) => designerIds.has(String(id)))) bucket = "graphic_designers";
    else if (t.taskType === "marketing") bucket = "marketing_manager";
    else if (t.taskType === "social") bucket = "social_media_manager";
    else if (t.taskType === "design") bucket = "graphic_designers";
    tasksByRole[bucket].tasks.push(t);
  }

  const enrichComment = (c) => ({
    ...mapId(c),
    authorName: nameOf(c.authorId),
  });

  const approvalSummary = {
    pending: approvals.filter((a) => PENDING_APPROVAL_STATUSES.includes(a.status)).length,
    approved: approvals.filter((a) => a.status === "approved" || a.status === "published").length,
    rejected: approvals.filter((a) => a.status === "rejected").length,
    revisions: approvals.filter((a) => a.status === "changes_requested").length,
  };

  const done = tasks.filter((t) => t.status === "done").length;
  const progress =
    tasks.length > 0 ? Math.round((done / tasks.length) * 100) : project.progress ?? 0;

  return {
    project: { ...mapId(project), progress },
    client: client ? mapId(client) : null,
    members,
    taskCount: tasks.length,
    tasks: enrichedTasks,
    tasksByRole,
    comments: comments.map(enrichComment),
    activities: activities.map((a) => ({
      ...mapId(a),
      actorName: nameOf(a.actorId),
    })),
    deliverables: deliverables.map((d) => mapId(d)),
    assets: assets.map((a) => mapId(a)),
    approvals: approvals.map((a) => mapId(a)),
    approvalSummary,
    lists: lists.map((l) => mapId(l)),
    team: {
      projectManagerName: nameOf(project.projectManagerId),
      marketingManagerName: nameOf(project.marketingManagerId),
      socialMediaManagerName: nameOf(project.socialMediaManagerId),
      designerNames: (project.graphicDesignerIds ?? []).map((id) => nameOf(id)).filter(Boolean),
    },
  };
}

export async function createPmProject(tenantId, workspaceId, userId, body) {
  const members = await loadWorkspaceMembers(tenantId, workspaceId);
  const pickRole = (persona) =>
    members.find((m) => m.persona === persona || m.persona === `${persona}_manager`)?.userId;

  let clientId = toObjectId(body.clientId);
  let clientName = body.clientName ?? "";
  if (body.newClient?.companyName?.trim()) {
    const client = await DesignClient.create({
      ...scope(tenantId, workspaceId),
      companyName: body.newClient.companyName.trim(),
      industry: body.newClient.industry ?? "",
      website: body.newClient.website ?? "",
      emails: body.newClient.emails ?? [],
      phones: body.newClient.phones ?? [],
      createdBy: userId,
    });
    clientId = client._id;
    clientName = client.companyName;
    await recordActivity(tenantId, workspaceId, userId, {
      type: "client_added",
      title: `Client ${clientName} added`,
      body: "",
    });
  } else if (clientId) {
    const client = await DesignClient.findById(clientId).lean();
    clientName = client?.companyName ?? clientName;
  }

  const memberSet = new Set();
  const ownerId = toObjectId(userId);
  if (ownerId) memberSet.add(ownerId.toString());
  for (const id of [
    body.projectManagerId,
    body.marketingManagerId,
    body.socialMediaManagerId,
    ...(body.graphicDesignerIds ?? []),
    ...(body.copywriterIds ?? []),
    ...(body.editorIds ?? []),
    ...(body.clientContactIds ?? []),
    ...(body.memberIds ?? []),
  ]) {
    const oid = toObjectId(id);
    if (oid) memberSet.add(oid.toString());
  }

  const estimatedBudget = safeNumber(body.estimatedBudget, 0);
  const approvedBudget = safeNumber(body.approvedBudget, 0);
  const projectManagerId = toObjectId(body.projectManagerId) ?? ownerId;
  const marketingManagerId =
    toObjectId(body.marketingManagerId) ?? toObjectId(pickRole("marketing_manager"));
  const socialMediaManagerId =
    toObjectId(body.socialMediaManagerId) ?? toObjectId(pickRole("marketing_manager"));

  const projectPayload = {
    ...scope(tenantId, workspaceId),
    name: body.projectName?.trim() || body.name?.trim(),
    projectCode: body.projectCode?.trim() || generateProjectCode(),
    description: body.description ?? "",
    projectType: pickEnum(
      body.projectType,
      [
        "branding",
        "social_media",
        "marketing_campaign",
        "uiux",
        "video",
        "web_design",
        "full_agency",
      ],
      "full_agency"
    ),
    priority: pickEnum(body.priority, ["low", "medium", "high", "urgent"], "medium"),
    status: pickEnum(
      body.status,
      ["planning", "active", "review", "completed", "archived"],
      "planning"
    ),
    clientName,
    clientId: clientId || undefined,
    startDate: parseDate(body.startDate),
    dueDate: parseDate(body.dueDate),
    estimatedDelivery: parseDate(body.estimatedDelivery),
    campaignLaunchDate: parseDate(body.campaignLaunchDate),
    budget: approvedBudget || estimatedBudget,
    estimatedBudget,
    approvedBudget,
    currency: body.currency ?? "USD",
    billingType: pickEnum(body.billingType, ["fixed", "monthly", "milestone"], "fixed"),
    color: body.color ?? "oklch(0.65 0.22 320)",
    memberIds: [...memberSet].map((id) => new mongoose.Types.ObjectId(id)),
    clientUserIds: (body.clientContactIds ?? [])
      .map((id) => toObjectId(id))
      .filter(Boolean),
    projectManagerId,
    graphicDesignerIds: (body.graphicDesignerIds ?? [])
      .map((id) => toObjectId(id))
      .filter(Boolean),
    copywriterIds: (body.copywriterIds ?? []).map((id) => toObjectId(id)).filter(Boolean),
    editorIds: (body.editorIds ?? []).map((id) => toObjectId(id)).filter(Boolean),
    clientContactIds: (body.clientContactIds ?? [])
      .map((id) => toObjectId(id))
      .filter(Boolean),
    approvalRequired: body.approvalRequired !== false,
    revisionLimit: safeNumber(body.revisionLimit, 3),
    internalVisibility: body.internalVisibility !== false,
    clientVisibility: body.clientVisibility !== false,
    autoNotifications: body.autoNotifications !== false,
    brandAssets: body.brandAssets ?? [],
    referenceLinks: body.referenceLinks ?? [],
    moodboardUrls: body.moodboardUrls ?? [],
    documentUrls: body.documentUrls ?? [],
    tags: Array.isArray(body.tags) ? body.tags.filter(Boolean) : [],
    objectives: body.objectives ?? "",
    milestones: Array.isArray(body.milestones)
      ? body.milestones
          .filter((m) => m?.title?.trim())
          .map((m, i) => ({
            title: m.title.trim(),
            dueDate: parseDate(m.dueDate),
            completed: Boolean(m.completed),
            order: m.order ?? i,
          }))
      : [],
    attachments: Array.isArray(body.attachments) ? body.attachments : [],
    createdBy: ownerId,
  };
  if (marketingManagerId) projectPayload.marketingManagerId = marketingManagerId;
  if (socialMediaManagerId) projectPayload.socialMediaManagerId = socialMediaManagerId;

  const project = await DesignProject.create(projectPayload);

  const { ensureDesignProjectConversation } = await import("./designProjectWorkspaceService.js");
  await ensureDesignProjectConversation(tenantId, workspaceId, project._id, userId);

  for (const def of PM_KANBAN_LISTS) {
    await DesignList.create({ ...scope(tenantId, workspaceId), projectId: project._id, ...def });
  }

  const startAt = parseDate(body.startDate) ?? parseDate(body.dueDate);
  const dueAt = parseDate(body.dueDate);
  if (startAt || dueAt) {
    const endAt = dueAt && dueAt >= (startAt ?? dueAt) ? dueAt : startAt ?? new Date();
    await upsertProjectTimelineEvent({
      tenantId,
      workspaceId,
      projectId: project._id,
      title: `${project.name} — timeline`,
      startAt: startAt ?? endAt,
      endAt,
      createdBy: ownerId,
    });
  }

  await recordActivity(tenantId, workspaceId, userId, {
    projectId: project._id,
    type: "project_created",
    title: `Project "${project.name}" created`,
    body: project.description ?? "",
    metadata: { projectCode: project.projectCode },
  });

  if (project.autoNotifications) {
    const memberIds = (project.memberIds ?? [])
      .map(String)
      .filter((id) => !(ownerId && String(ownerId) === id));
    await notifyUsers(
      {
        tenantId,
        workspaceId,
        type: "task_assigned",
        title: "Added to project",
        body: project.name,
        linkKind: "project",
        linkId: String(project._id),
      },
      memberIds
    );
  }

  const clientIds = (project.clientUserIds ?? []).map(String).filter(Boolean);
  if (clientIds.length) {
    const { grantClientProjectAccess } = await import("./designClientService.js");
    await grantClientProjectAccess({
      tenantId,
      workspaceId,
      projectId: project._id,
      clientUserIds: clientIds,
      invitedBy: userId,
    });
  }

  return mapId(project);
}

export async function updatePmProject(tenantId, workspaceId, userId, projectId, body) {
  const project = await DesignProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
    archived: false,
  });
  if (!project) return null;

  const fields = [
    "name", "description", "projectType", "priority", "status", "clientName", "clientId",
    "startDate", "dueDate", "estimatedDelivery", "campaignLaunchDate", "estimatedBudget",
    "approvedBudget", "currency", "billingType", "color", "approvalRequired", "revisionLimit",
    "internalVisibility", "clientVisibility", "autoNotifications", "brandAssets", "referenceLinks",
    "moodboardUrls", "documentUrls", "tags", "projectManagerId", "marketingManagerId", "socialMediaManagerId",
    "graphicDesignerIds", "copywriterIds", "editorIds", "clientContactIds", "memberIds", "clientUserIds",
  ];
  for (const f of fields) {
    if (body[f] !== undefined) project[f] = body[f];
  }
  if (body.projectName) project.name = body.projectName.trim();
  if (body.startDate !== undefined) project.startDate = body.startDate ? new Date(body.startDate) : null;
  if (body.dueDate !== undefined) project.dueDate = body.dueDate ? new Date(body.dueDate) : null;
  await project.save();

  if (body.startDate !== undefined || body.dueDate !== undefined) {
    const startAt = project.startDate ?? project.dueDate;
    const endAt = project.dueDate && project.dueDate >= (startAt ?? project.dueDate) ? project.dueDate : startAt;
    if (startAt || endAt) {
      await upsertProjectTimelineEvent({
        tenantId,
        workspaceId,
        projectId: project._id,
        title: `${project.name} — timeline`,
        startAt: startAt ?? endAt,
        endAt: endAt ?? startAt,
        createdBy: userId,
      });
    }
  }

  await recordActivity(tenantId, workspaceId, userId, {
    projectId: project._id,
    type: "project_updated",
    title: `Project "${project.name}" updated`,
  });

  return mapId(project);
}

export async function archivePmProject(tenantId, workspaceId, userId, projectId) {
  const project = await DesignProject.findOneAndUpdate(
    { ...scope(tenantId, workspaceId), _id: projectId },
    { $set: { archived: true, status: "archived" } },
    { new: true }
  );
  if (!project) return false;
  await recordActivity(tenantId, workspaceId, userId, {
    projectId: project._id,
    type: "project_updated",
    title: `Project "${project.name}" archived`,
  });
  return true;
}

export async function getPmKanban(tenantId, workspaceId, projectId, workspaceRole, userId) {
  return getDesignBoard(tenantId, workspaceId, projectId, workspaceRole, userId);
}

export async function createPmTask(tenantId, workspaceId, userId, projectId, body) {
  const project = await DesignProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
    archived: false,
  });
  if (!project) return null;

  let listId = body.listId;
  if (!listId) {
    const first = await DesignList.findOne({ projectId, ...scope(tenantId, workspaceId) }).sort({
      order: 1,
    });
    listId = first?._id;
  }
  if (!listId) return null;

  const list = await DesignList.findById(listId);
  const status = body.status ?? list?.statusGroup ?? "todo";

  const maxOrder = await DesignTask.findOne({ listId }).sort({ order: -1 }).select("order").lean();
  const order = body.order ?? (maxOrder?.order ?? 0) + 1;

  const task = await DesignTask.create({
    ...scope(tenantId, workspaceId),
    projectId,
    listId,
    title: body.title.trim(),
    description: body.description ?? "",
    status,
    taskType: body.taskType ?? "general",
    priority: body.priority ?? "medium",
    dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
    assigneeIds: body.assigneeIds ?? (body.assigneeId ? [body.assigneeId] : []),
    reviewerId: body.reviewerId,
    campaignId: body.campaignId || body.relatedCampaign,
    labels: body.labels ?? [],
    order,
    estimatedHours: body.estimatedHours ?? 0,
    checklist: body.checklist ?? [],
    progressPercent: body.progressPercent ?? 0,
    source: "project_manager",
    assignedBy: userId,
    createdBy: userId,
  });

  await syncProjectProgress(tenantId, workspaceId, projectId);
  await recordActivity(tenantId, workspaceId, userId, {
    projectId,
    taskId: task._id,
    type: "task_created",
    title: `Task "${task.title}" created`,
  });

  await notifyUsers(
    {
      tenantId,
      workspaceId,
      type: "task_assigned",
      title: "New task assigned",
      body: task.title,
      linkKind: "task",
      linkId: String(task._id),
    },
    (task.assigneeIds ?? []).map(String)
  );

  if (task.dueDate) {
    await upsertTaskDueEvent({
      tenantId,
      workspaceId,
      projectId,
      taskId: task._id,
      title: `Task due: ${task.title}`,
      dueAt: new Date(task.dueDate),
      createdBy: userId,
    });
  }

  return mapId(task);
}

export async function updatePmTask(tenantId, workspaceId, userId, taskId, body) {
  const task = await DesignTask.findOne({ ...scope(tenantId, workspaceId), _id: taskId });
  if (!task) return null;

  const fields = [
    "title", "description", "status", "taskType", "priority", "assigneeIds", "reviewerId",
    "labels", "notes", "internalNotes", "progressPercent", "estimatedHours", "checklist", "attachments", "workflowStatus",
  ];
  for (const f of fields) {
    if (body[f] !== undefined) task[f] = body[f];
  }
  if (body.title?.trim()) task.title = body.title.trim();
  if (body.dueDate !== undefined) task.dueDate = body.dueDate ? new Date(body.dueDate) : null;
  if (body.listId) {
    const list = await DesignList.findOne({
      _id: body.listId,
      projectId: task.projectId,
      ...scope(tenantId, workspaceId),
    });
    if (list) {
      task.listId = list._id;
      if (!body.status) task.status = list.statusGroup;
    }
  }
  if (body.assigneeId && !body.assigneeIds) {
    task.assigneeIds = [toObjectId(body.assigneeId)].filter(Boolean);
  }

  await task.save();
  await syncProjectProgress(tenantId, workspaceId, task.projectId);
  await recordActivity(tenantId, workspaceId, userId, {
    projectId: task.projectId,
    taskId: task._id,
    type: body.status === "done" ? "task_completed" : "task_updated",
    title: `Task "${task.title}" updated`,
  });

  const notifyAssignees = (task.assigneeIds ?? [])
    .map(String)
    .filter((id) => id && id !== String(userId));
  await notifyUsers(
    {
      tenantId,
      workspaceId,
      type: "task_assigned",
      title: "Task updated",
      body: task.title,
      linkKind: "task",
      linkId: String(task._id),
    },
    notifyAssignees
  );

  if (task.dueDate) {
    await upsertTaskDueEvent({
      tenantId,
      workspaceId,
      projectId: task.projectId,
      taskId: task._id,
      title: `Task due: ${task.title}`,
      dueAt: new Date(task.dueDate),
      createdBy: userId,
    });
  }

  return mapId(task);
}

export async function deletePmTask(tenantId, workspaceId, userId, taskId) {
  const task = await DesignTask.findOne({ ...scope(tenantId, workspaceId), _id: taskId });
  if (!task) return false;
  const projectId = task.projectId;
  const title = task.title;
  await DesignTask.deleteOne({ _id: task._id });
  await syncProjectProgress(tenantId, workspaceId, projectId);
  await recordActivity(tenantId, workspaceId, userId, {
    projectId,
    type: "task_moved",
    title: `Task "${title}" removed`,
  });
  return true;
}

export async function listPmProjectComments(tenantId, workspaceId, projectId, taskId) {
  const filter = { ...scope(tenantId, workspaceId), projectId };
  if (taskId) filter.taskId = taskId;
  const comments = await DesignProjectComment.find(filter).sort({ createdAt: -1 }).lean();
  const authorIds = [...new Set(comments.map((c) => String(c.authorId)))];
  const users = authorIds.length
    ? await User.find({ _id: { $in: authorIds } }).select("name email").lean()
    : [];
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));
  return comments.map((c) => ({
    ...mapId(c),
    authorName: byId[String(c.authorId)]?.name ?? "Member",
  }));
}

export async function movePmTask(tenantId, workspaceId, userId, taskId, body) {
  const prev = await DesignTask.findOne({ ...scope(tenantId, workspaceId), _id: taskId }).lean();
  const moved = await moveDesignTask({
    tenantId,
    workspaceId,
    taskId,
    listId: body.listId,
    order: body.order,
    status: body.status,
  });
  if (!moved) return null;
  if (prev?.projectId) await syncProjectProgress(tenantId, workspaceId, prev.projectId);
  await recordActivity(tenantId, workspaceId, userId, {
    projectId: prev?.projectId,
    taskId,
    type: "task_moved",
    title: `Task moved to ${body.status ?? "new column"}`,
    metadata: { listId: body.listId },
  });
  return moved;
}

export async function getPmCalendarReview(tenantId, workspaceId) {
  const s = scope(tenantId, workspaceId);
  const now = new Date();
  const rangeEnd = new Date(now);
  rangeEnd.setDate(rangeEnd.getDate() + 60);

  const [events, posts, campaigns, projects, comments] = await Promise.all([
    DesignCalendarEvent.find({ ...s, startAt: { $gte: now, $lte: rangeEnd } })
      .sort({ startAt: 1 })
      .lean(),
    DesignContentPost.find({ ...s, scheduledAt: { $gte: now, $lte: rangeEnd } })
      .sort({ scheduledAt: 1 })
      .lean(),
    DesignCampaign.find(s).lean(),
    DesignProject.find({ ...s, archived: false }).lean(),
    DesignProjectComment.find({ ...s, context: "calendar" }).sort({ createdAt: -1 }).lean(),
  ]);

  return {
    events: events.map((e) => mapId(e)),
    posts: posts.map((p) => mapId(p)),
    campaigns: campaigns.map((c) => mapId(c)),
    projects: projects.map((p) => mapId(p)),
    comments: comments.map((c) => mapId(c)),
  };
}

export async function addPmCalendarComment(tenantId, workspaceId, userId, body) {
  const comment = await DesignProjectComment.create({
    ...scope(tenantId, workspaceId),
    projectId: body.projectId,
    calendarEventId: body.calendarEventId,
    taskId: body.taskId,
    authorId: userId,
    body: body.body.trim(),
    taggedUserIds: body.taggedUserIds ?? [],
    attachments: body.attachments ?? [],
    status: "open",
    context: "calendar",
  });

  await recordActivity(tenantId, workspaceId, userId, {
    projectId: body.projectId,
    type: "calendar_review",
    title: "Calendar review comment added",
    body: body.body.slice(0, 120),
  });

  for (const uid of body.taggedUserIds ?? []) {
    await notifyUser({
      tenantId,
      workspaceId,
      userId: uid,
      type: "message",
      title: "Mentioned in calendar review",
      body: body.body.slice(0, 80),
      linkKind: "project",
      linkId: String(body.projectId ?? ""),
    });
  }

  return mapId(comment);
}

export async function getPmWorkflow(tenantId, workspaceId) {
  const s = scope(tenantId, workspaceId);
  const now = new Date();
  const [activities, tasks, projects, comments] = await Promise.all([
    DesignProjectActivity.find(s).sort({ createdAt: -1 }).limit(50).lean(),
    DesignTask.find(s).lean(),
    DesignProject.find({ ...s, archived: false }).lean(),
    DesignProjectComment.find(s).sort({ createdAt: -1 }).limit(30).lean(),
  ]);

  const overdue = tasks.filter((t) => t.dueDate && new Date(t.dueDate) < now && t.status !== "done");
  const blocked = tasks.filter((t) => t.status === "blocked");

  return {
    activities: activities.map((a) => mapId(a)),
    overdueTasks: overdue.map((t) => ({ ...mapId(t), projectId: String(t.projectId) })),
    blockedTasks: blocked.map((t) => ({ ...mapId(t), projectId: String(t.projectId) })),
    recentComments: comments.map((c) => mapId(c)),
    projects: projects.map((p) => mapId(p)),
  };
}

export async function getPmAnalytics(tenantId, workspaceId) {
  const hub = await getPmHub(tenantId, workspaceId, null);
  const s = scope(tenantId, workspaceId);
  const tasks = await DesignTask.find(s).lean();
  const revisions = await DesignRevision.find(s).lean();

  const approvalTurnaround =
    revisions.filter((r) => r.status === "approved").length /
    Math.max(1, revisions.length);

  return {
    stats: hub.stats,
    charts: {
      ...hub.charts,
      completionRate: [
        { label: "Done", value: hub.stats.completedTasks },
        { label: "Open", value: hub.stats.totalTasks - hub.stats.completedTasks },
      ],
      revisionsByStatus: ["pending", "in_review", "approved", "needs_revision"].map(
        (status) => ({
          label: status,
          value: revisions.filter((r) => r.status === status).length,
        })
      ),
    },
    metrics: {
      taskCompletionRate:
        hub.stats.totalTasks > 0
          ? Math.round((hub.stats.completedTasks / hub.stats.totalTasks) * 100)
          : 0,
      approvalTurnaroundPct: Math.round(approvalTurnaround * 100),
      avgTasksPerProject:
        hub.stats.activeProjects > 0
          ? Math.round(hub.stats.totalTasks / hub.stats.activeProjects)
          : 0,
    },
  };
}

export async function listPmClients(tenantId, workspaceId) {
  const clients = await DesignClient.find({ ...scope(tenantId, workspaceId), status: { $ne: "archived" } })
    .sort({ companyName: 1 })
    .lean();
  const projects = await DesignProject.find({ ...scope(tenantId, workspaceId), archived: false })
    .select("clientId")
    .lean();
  const countByClient = {};
  for (const p of projects) {
    if (!p.clientId) continue;
    const k = String(p.clientId);
    countByClient[k] = (countByClient[k] ?? 0) + 1;
  }
  return clients.map((c) => ({
    ...mapId(c),
    projectCount: countByClient[String(c._id)] ?? 0,
  }));
}

export async function createPmClient(tenantId, workspaceId, userId, body) {
  const client = await DesignClient.create({
    ...scope(tenantId, workspaceId),
    companyName: body.companyName.trim(),
    logo: body.logo ?? "",
    industry: body.industry ?? "",
    website: body.website ?? "",
    emails: body.emails ?? [],
    phones: body.phones ?? [],
    billingAddress: body.billingAddress ?? "",
    country: body.country ?? "",
    timezone: body.timezone ?? "",
    notes: body.notes ?? "",
    socialLinks: body.socialLinks ?? {},
    primaryContactName: body.primaryContactName ?? "",
    createdBy: userId,
  });
  await recordActivity(tenantId, workspaceId, userId, {
    type: "client_added",
    title: `Client ${client.companyName} created`,
  });
  return mapId(client);
}

export async function updatePmClient(tenantId, workspaceId, userId, clientId, body) {
  const allowed = [
    "companyName",
    "logo",
    "industry",
    "website",
    "emails",
    "phones",
    "billingAddress",
    "country",
    "timezone",
    "notes",
    "socialLinks",
    "primaryContactName",
    "status",
  ];
  const patch = {};
  for (const key of allowed) {
    if (body[key] !== undefined) patch[key] = body[key];
  }
  const client = await DesignClient.findOneAndUpdate(
    { ...scope(tenantId, workspaceId), _id: clientId },
    { $set: patch },
    { new: true }
  );
  if (!client) return null;
  await recordActivity(tenantId, workspaceId, userId, {
    type: "client_added",
    title: `Client ${client.companyName} updated`,
  });
  return mapId(client);
}

export async function getPmClientDetail(tenantId, workspaceId, clientId) {
  const s = scope(tenantId, workspaceId);
  const client = await DesignClient.findOne({ ...s, _id: clientId }).lean();
  if (!client) return null;

  const projects = await DesignProject.find({ ...s, clientId, archived: false })
    .sort({ updatedAt: -1 })
    .lean();
  const projectIds = projects.map((p) => p._id);

  const [activities, approvals, deliverables, members] = await Promise.all([
    projectIds.length
      ? DesignProjectActivity.find({ ...s, projectId: { $in: projectIds } })
          .sort({ createdAt: -1 })
          .limit(60)
          .lean()
      : [],
    projectIds.length
      ? DesignApproval.find({ ...s, projectId: { $in: projectIds } })
          .sort({ updatedAt: -1 })
          .limit(40)
          .lean()
      : [],
    DesignDeliverable.find({ ...s, clientId }).sort({ updatedAt: -1 }).limit(40).lean(),
    loadWorkspaceMembers(tenantId, workspaceId),
  ]);

  const memberById = Object.fromEntries(members.map((m) => [m.userId, m]));
  const users =
    activities.length > 0
      ? await User.find({
          _id: {
            $in: [...new Set(activities.map((a) => a.actorId).filter(Boolean))],
          },
        })
          .select("name email")
          .lean()
      : [];
  const userById = Object.fromEntries(users.map((u) => [String(u._id), u]));

  return {
    client: mapId(client),
    projects: projects.map((p) => mapId(p)),
    activities: activities.map((a) => ({
      ...mapId(a),
      actorName:
        userById[String(a.actorId)]?.name ?? memberById[String(a.actorId)]?.name ?? "Member",
    })),
    approvals: approvals.map((a) => mapId(a)),
    deliverables: deliverables.map((d) => mapId(d)),
  };
}

export async function archivePmClient(tenantId, workspaceId, userId, clientId) {
  const client = await DesignClient.findOneAndUpdate(
    { ...scope(tenantId, workspaceId), _id: clientId },
    { $set: { status: "archived" } },
    { new: true }
  );
  if (!client) return null;
  await recordActivity(tenantId, workspaceId, userId, {
    type: "client_added",
    title: `Client ${client.companyName} archived`,
  });
  return mapId(client);
}

export async function getPmProjectCalendar(tenantId, workspaceId, projectId) {
  const s = scope(tenantId, workspaceId);
  const project = await DesignProject.findOne({
    ...s,
    _id: projectId,
    archived: false,
  }).lean();
  if (!project) return null;

  const now = new Date();
  const rangeEnd = new Date(now);
  rangeEnd.setDate(rangeEnd.getDate() + 120);

  const [events, tasks, posts] = await Promise.all([
    DesignCalendarEvent.find({
      ...s,
      projectId,
      startAt: { $lte: rangeEnd },
    })
      .sort({ startAt: 1 })
      .lean(),
    DesignTask.find({
      ...s,
      projectId,
      $or: [{ dueDate: { $ne: null } }, { startDate: { $ne: null } }],
    })
      .sort({ dueDate: 1 })
      .lean(),
    DesignContentPost.find({
      ...s,
      projectId,
      scheduledAt: { $gte: now, $lte: rangeEnd },
    })
      .sort({ scheduledAt: 1 })
      .lean(),
  ]);

  const milestones = (project.milestones ?? []).map((m, i) => ({
    id: `milestone-${i}`,
    kind: "milestone",
    title: m.title,
    startAt: m.dueDate,
    endAt: m.dueDate,
    completed: m.completed,
  }));

  const taskItems = tasks
    .filter((t) => t.dueDate || t.startDate)
    .map((t) => ({
      id: String(t._id),
      kind: "task",
      title: t.title,
      startAt: t.startDate ?? t.dueDate,
      endAt: t.dueDate ?? t.startDate,
      status: t.status,
      priority: t.priority,
    }));

  return {
    project: mapId(project),
    items: [
      ...milestones,
      ...events.map((e) => ({
        ...mapId(e),
        kind: e.eventType ?? "event",
      })),
      ...taskItems,
      ...posts.map((p) => ({
        ...mapId(p),
        kind: "scheduled_post",
        title: p.title ?? p.caption?.slice(0, 60) ?? "Scheduled post",
        startAt: p.scheduledAt,
        endAt: p.scheduledAt,
      })),
    ].filter((i) => i.startAt || i.endAt),
    projectDueDate: project.dueDate,
  };
}

export async function listPmDeliverables(tenantId, workspaceId, projectId) {
  const filter = { ...scope(tenantId, workspaceId) };
  if (projectId) filter.projectId = projectId;
  const items = await DesignDeliverable.find(filter).sort({ updatedAt: -1 }).lean();
  return items.map((d) => mapId(d));
}

export async function createPmDeliverable(tenantId, workspaceId, userId, body) {
  const doc = await DesignDeliverable.create({
    ...scope(tenantId, workspaceId),
    projectId: body.projectId,
    clientId: body.clientId,
    title: body.title.trim(),
    description: body.description ?? "",
    kind: body.kind ?? "other",
    fileUrl: body.fileUrl ?? "",
    folder: body.folder ?? "",
    approvalStatus: body.approvalStatus ?? "draft",
    uploadedBy: userId,
    dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
  });
  await recordActivity(tenantId, workspaceId, userId, {
    projectId: body.projectId,
    type: "deliverable_added",
    title: `Deliverable "${doc.title}" added`,
  });
  return mapId(doc);
}

export async function addPmProjectComment(tenantId, workspaceId, userId, body) {
  const comment = await DesignProjectComment.create({
    ...scope(tenantId, workspaceId),
    projectId: body.projectId,
    taskId: body.taskId,
    parentId: body.parentId,
    authorId: userId,
    body: body.body.trim(),
    taggedUserIds: body.taggedUserIds ?? [],
    context: body.context ?? "project",
    status: "open",
  });
  await recordActivity(tenantId, workspaceId, userId, {
    projectId: body.projectId,
    taskId: body.taskId,
    type: "comment_added",
    title: "Comment added",
    body: body.body.slice(0, 120),
  });
  return mapId(comment);
}

export async function markPmNotificationsRead(tenantId, workspaceId, userId, ids) {
  const filter = { tenantId, workspaceId, userId, readAt: null };
  if (ids?.length) filter._id = { $in: ids };
  await DesignNotification.updateMany(filter, { $set: { readAt: new Date() } });
  return true;
}
