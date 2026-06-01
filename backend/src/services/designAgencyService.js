import { DesignProject } from "../models/DesignProject.js";
import { DesignList } from "../models/DesignList.js";
import { DesignTask } from "../models/DesignTask.js";
import { DesignAsset } from "../models/DesignAsset.js";
import { DesignCampaign } from "../models/DesignCampaign.js";
import { DesignContentPost } from "../models/DesignContentPost.js";
import { DesignRevision } from "../models/DesignRevision.js";
import { DesignCalendarEvent } from "../models/DesignCalendarEvent.js";
import { DesignSocialTask } from "../models/DesignSocialTask.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";

const DEFAULT_LISTS = [
  { name: "Brief", statusGroup: "todo", order: 0 },
  { name: "In Progress", statusGroup: "in_progress", order: 1 },
  { name: "Client Review", statusGroup: "review", order: 2 },
  { name: "Approved", statusGroup: "done", order: 3 },
];

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

/** Map workspace role → design persona for filtering. */
export function resolveDesignPersona(workspaceRole) {
  switch (workspaceRole) {
    case "owner":
    case "admin":
    case "manager":
      return "project_manager";
    case "teacher":
    case "student":
      return "marketing_manager";
    case "member":
      return "graphic_designer";
    case "viewer":
      return "client";
    default:
      return "graphic_designer";
  }
}

export async function ensureDesignAgencySeed({ tenantId, workspaceId, userId }) {
  // NO-OP by design.
  // This project must never auto-create demo data in empty workspaces.
  // Kept only for backwards-compatibility with old call-sites.
  void tenantId;
  void workspaceId;
  void userId;
}

async function loadMembers(tenantId, workspaceId) {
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

function filterProjectsForPersona(projects, persona, userId, clientProjectIds) {
  if (persona === "project_manager") return projects;
  if (persona === "client") {
    return projects.filter(
      (p) =>
        clientProjectIds.has(String(p._id)) ||
        (p.clientUserIds && p.clientUserIds.map(String).includes(userId))
    );
  }
  return projects.filter(
    (p) => !p.memberIds?.length || p.memberIds.map(String).includes(userId)
  );
}

function filterTasksForPersona(tasks, persona, userId) {
  if (persona === "project_manager") return tasks;
  if (persona === "graphic_designer") {
    return tasks.filter(
      (t) =>
        t.taskType === "design" &&
        (!t.assigneeIds?.length || t.assigneeIds.map(String).includes(userId))
    );
  }
  if (persona === "marketing_manager") {
    return tasks.filter(
      (t) => t.taskType === "marketing" || t.taskType === "social" || t.taskType === "general"
    );
  }
  return tasks;
}

function filterEventsForPersona(events, persona) {
  if (persona === "project_manager") return events;
  const map = {
    graphic_designer: ["all", "designer"],
    marketing_manager: ["all", "marketing", "social"],
    client: ["all", "client"],
  };
  const allowed = map[persona] ?? ["all"];
  return events.filter((e) => allowed.includes(e.audience));
}

export async function getDesignHub(tenantId, workspaceId, userId, workspaceRole) {
  const persona = resolveDesignPersona(workspaceRole);
  const s = scope(tenantId, workspaceId);
  const now = new Date();
  const monthAhead = new Date(now);
  monthAhead.setDate(monthAhead.getDate() + 45);

  const [projects, tasks, campaigns, posts, assets, revisions, events, members, socialTasks] =
    await Promise.all([
      DesignProject.find({ ...s, archived: false }).sort({ updatedAt: -1 }).lean(),
      DesignTask.find(s).lean(),
      DesignCampaign.find(s).lean(),
      DesignContentPost.find(s).sort({ scheduledAt: 1 }).lean(),
      DesignAsset.find(s).sort({ createdAt: -1 }).limit(30).lean(),
      DesignRevision.find(s).sort({ updatedAt: -1 }).lean(),
      DesignCalendarEvent.find({ ...s, startAt: { $gte: now, $lte: monthAhead } })
        .sort({ startAt: 1 })
        .lean(),
      loadMembers(tenantId, workspaceId),
      DesignSocialTask.find(
        persona === "marketing_manager"
          ? { ...s, $or: [{ assigneeId: userId }, { createdBy: userId }] }
          : s
      )
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

  const clientProjectIds = new Set(
    projects
      .filter((p) => p.clientUserIds?.map(String).includes(String(userId)))
      .map((p) => String(p._id))
  );

  const visibleProjects = filterProjectsForPersona(projects, persona, String(userId), clientProjectIds);
  const projectIds = new Set(visibleProjects.map((p) => String(p._id)));
  const visibleTasks = filterTasksForPersona(
    tasks.filter((t) => projectIds.has(String(t.projectId))),
    persona,
    String(userId)
  );
  const visibleEvents = filterEventsForPersona(
    events.filter((e) => !e.projectId || projectIds.has(String(e.projectId))),
    persona
  );

  const done = visibleTasks.filter((t) => t.status === "done").length;
  const pendingApprovals = revisions.filter((r) => r.status === "in_review").length;

  const clientSafeProjects =
    persona === "client"
      ? visibleProjects.map((p) => {
          const { budget, approvedBudget, estimatedBudget, revenue, ...rest } = p;
          return rest;
        })
      : visibleProjects;

  const clientSafeTasks =
    persona === "client"
      ? visibleTasks
          .filter((t) => ["review", "done"].includes(t.status))
          .map((t) => {
            const { internalNotes, ...rest } = t;
            return rest;
          })
      : visibleTasks;

  const visibleAssets =
    persona === "client" ? [] : assets;

  const visibleRevisions =
    persona === "client"
      ? revisions
          .filter((r) => projectIds.has(String(r.projectId)))
          .filter((r) => ["approved", "final_approved"].includes(r.status))
      : revisions;

  const visibleCampaigns =
    persona === "client" ? [] : campaigns;

  const visiblePosts =
    persona === "client"
      ? posts.filter((p) => p.status === "published" || p.workflowStatus === "published")
      : posts;

  const visibleSocialTasks =
    persona === "client" ? [] : socialTasks;

  return {
    persona,
    stats: {
      activeProjects: visibleProjects.filter((p) => p.status === "active").length,
      pendingTasks: visibleTasks.filter((t) => t.status !== "done").length,
      completedTasks: done,
      pendingApprovals,
      scheduledPosts: visiblePosts.filter((p) => p.status === "scheduled").length,
      campaignCount: visibleCampaigns.length,
      teamSize: members.length,
      revenue: persona === "client" ? 0 : visibleProjects.reduce((sum, p) => sum + (p.budget || 0), 0),
    },
    projects: clientSafeProjects.map((p) => ({ ...p, id: String(p._id) })),
    tasks: clientSafeTasks.map((t) => ({ ...t, id: String(t._id), projectId: String(t.projectId) })),
    campaigns: visibleCampaigns.map((c) => ({ ...c, id: String(c._id) })),
    posts: visiblePosts.map((p) => ({
      ...p,
      id: String(p._id),
      campaignId: p.campaignId ? String(p.campaignId) : undefined,
      workflowStatus: p.workflowStatus ?? (p.status === "published" ? "published" : p.status === "scheduled" ? "scheduled" : "draft"),
    })),
    socialTasks: visibleSocialTasks.map((t) => ({ ...t, id: String(t._id) })),
    assets: visibleAssets.map((a) => ({ ...a, id: String(a._id) })),
    revisions: visibleRevisions.map((r) => ({ ...r, id: String(r._id) })),
    events: visibleEvents.map((e) => ({ ...e, id: String(e._id) })),
    members,
    chartData: ["Mon", "Tue", "Wed", "Thu", "Fri"].map((label, i) => ({
      label,
      value: Math.max(3, done + i * 2),
    })),
    activities: visibleTasks.slice(0, 6).map((t) => ({
      type: "task",
      title: t.title,
      at: t.updatedAt,
      status: t.status,
    })),
  };
}

export async function getDesignBoard(tenantId, workspaceId, projectId, workspaceRole, userId) {
  const persona = resolveDesignPersona(workspaceRole);
  const project = await DesignProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
    archived: false,
  }).lean();
  if (!project) return null;

  const lists = await DesignList.find({ projectId }).sort({ order: 1 }).lean();
  let tasks = await DesignTask.find({ projectId }).sort({ order: 1 }).lean();
  tasks = filterTasksForPersona(tasks, persona, String(userId));

  const tasksByList = {};
  for (const list of lists) {
    const lid = String(list._id);
    tasksByList[lid] = tasks
      .filter((t) => String(t.listId) === lid)
      .map((t) => ({ ...t, id: String(t._id), listId: lid }));
  }

  return {
    project: { ...project, id: String(project._id) },
    lists: lists.map((l) => ({ ...l, id: String(l._id) })),
    tasksByList,
  };
}

export async function moveDesignTask({ tenantId, workspaceId, taskId, listId, order, status }) {
  const task = await DesignTask.findOne({ ...scope(tenantId, workspaceId), _id: taskId });
  if (!task) return null;

  if (listId) {
    const list = await DesignList.findOne({ _id: listId, projectId: task.projectId });
    if (!list) return null;
    task.listId = list._id;
    task.status = status || list.statusGroup;
  }
  if (order !== undefined) task.order = order;
  await task.save();
  return { ...task.toJSON(), id: String(task._id) };
}
