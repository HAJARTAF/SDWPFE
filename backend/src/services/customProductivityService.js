import mongoose from "mongoose";
import { User } from "../models/User.js";
import { ProductivityActivityLog } from "../models/ProductivityActivityLog.js";
import { enrichActivitiesWithActors, getAnalytics } from "./customCollaborationService.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { ProductivityProject } from "../models/ProductivityProject.js";
import { ProductivityList } from "../models/ProductivityList.js";
import { ProductivityFolder } from "../models/ProductivityFolder.js";
import { ProductivityTask } from "../models/ProductivityTask.js";
import { ProductivityCalendarEvent } from "../models/ProductivityCalendarEvent.js";
import { ProductivityNotification } from "../models/ProductivityNotification.js";
import { ProductivityDashboardWidget } from "../models/ProductivityDashboardWidget.js";
import { ProductivityDocument } from "../models/ProductivityDocument.js";
import { ProductivityDailyLog } from "../models/ProductivityDailyLog.js";

const DEFAULT_LISTS = [
  { name: "To Do", statusGroup: "todo", order: 0 },
  { name: "In Progress", statusGroup: "in_progress", order: 1 },
  { name: "Review", statusGroup: "review", order: 2 },
  { name: "Done", statusGroup: "done", order: 3 },
];

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export async function ensureCustomProductivitySeed({ tenantId, workspaceId, userId }) {
  const existing = await ProductivityProject.countDocuments({ ...scope(tenantId, workspaceId) });
  if (existing > 0) return;

  const project = await ProductivityProject.create({
    tenantId,
    workspaceId,
    name: "Getting Started",
    description: "Your first project — rename it or create new ones anytime.",
    color: "oklch(0.55 0.12 280)",
    createdBy: userId,
  });

  const lists = [];
  for (const def of DEFAULT_LISTS) {
    lists.push(
      await ProductivityList.create({
        tenantId,
        workspaceId,
        projectId: project._id,
        ...def,
      })
    );
  }

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrow);
  tomorrowEnd.setHours(11, 0, 0, 0);

  await ProductivityCalendarEvent.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    title: "Welcome — kickoff",
    description: "Your workspace is ready. Add real meetings and milestones here anytime.",
    startAt: tomorrow,
    endAt: tomorrowEnd,
    eventType: "milestone",
    priority: "medium",
    status: "planned",
    userId,
    createdBy: userId,
  });

  await ProductivityDashboardWidget.insertMany([
    {
      tenantId,
      workspaceId,
      userId,
      widgetType: "tasks_summary",
      title: "Tasks",
      layout: { x: 0, y: 0, w: 2, h: 1 },
    },
    {
      tenantId,
      workspaceId,
      userId,
      widgetType: "calendar_preview",
      title: "Calendar",
      layout: { x: 2, y: 0, w: 2, h: 1 },
    },
    {
      tenantId,
      workspaceId,
      userId,
      widgetType: "activity",
      title: "Activity",
      layout: { x: 0, y: 1, w: 2, h: 1 },
    },
    {
      tenantId,
      workspaceId,
      userId,
      widgetType: "chart",
      title: "Productivity",
      layout: { x: 2, y: 1, w: 2, h: 1 },
    },
  ]);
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
  }));
}

export async function getCustomHub(tenantId, workspaceId, userId) {
  await ensureCustomProductivitySeed({ tenantId, workspaceId, userId });

  const s = scope(tenantId, workspaceId);
  const now = new Date();
  const weekAhead = new Date(now);
  weekAhead.setDate(weekAhead.getDate() + 7);

  const [
    projects,
    tasks,
    events,
    notifications,
    documents,
    widgets,
    members,
    activityRows,
  ] = await Promise.all([
    ProductivityProject.find({ ...s, archived: false }).sort({ updatedAt: -1 }).lean(),
    ProductivityTask.find(s).lean(),
    ProductivityCalendarEvent.find({ ...s, startAt: { $gte: now, $lte: weekAhead } })
      .sort({ startAt: 1 })
      .limit(12)
      .lean(),
    ProductivityNotification.find({ ...s, userId })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    ProductivityDocument.find(s).sort({ createdAt: -1 }).limit(20).lean(),
    ProductivityDashboardWidget.find({ ...s, userId }).sort({ "layout.y": 1, "layout.x": 1 }).lean(),
    loadMembers(tenantId, workspaceId),
    ProductivityActivityLog.find(s).sort({ createdAt: -1 }).limit(15).lean(),
  ]);

  const done = tasks.filter((t) => t.status === "done").length;
  const overdue = tasks.filter(
    (t) => t.dueDate && t.status !== "done" && new Date(t.dueDate) < now
  ).length;
  const dueSoon = tasks.filter(
    (t) =>
      t.dueDate &&
      t.status !== "done" &&
      new Date(t.dueDate) >= now &&
      new Date(t.dueDate) <= weekAhead
  ).length;

  const enrichedActivities = await enrichActivitiesWithActors(activityRows);
  const activities = enrichedActivities.map((a) => ({
    type: a.type,
    title: a.title,
    body: a.body,
    at: a.createdAt,
    actorId: a.actorId,
    actorName: a.actorName,
  }));

  const analytics = await getAnalytics(tenantId, workspaceId);

  return {
    stats: {
      projectsCount: projects.length,
      tasksTotal: tasks.length,
      tasksCompleted: done,
      tasksOverdue: overdue,
      tasksDueSoon: dueSoon,
      unreadNotifications: notifications.filter((n) => !n.readAt).length,
      membersCount: members.length,
      completionRate: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    },
    projects: projects.map((p) => ({ ...p, id: String(p._id) })),
    upcomingEvents: events.map((e) => ({ ...e, id: String(e._id) })),
    recentTasks: tasks
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, 8)
      .map((t) => ({ ...t, id: String(t._id) })),
    notifications: notifications.map((n) => ({
      ...n,
      id: String(n._id),
      read: Boolean(n.readAt),
    })),
    documents: documents.map((d) => ({ ...d, id: String(d._id) })),
    widgets: widgets.map((w) => ({ ...w, id: String(w._id) })),
    members,
    activities: activities.slice(0, 15),
    chartData: analytics.chartData,
    analytics,
  };
}

export async function getProjectBoard(tenantId, workspaceId, projectId) {
  const project = await ProductivityProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
    archived: false,
  }).lean();
  if (!project) return null;

  const lists = await ProductivityList.find({ projectId }).sort({ order: 1 }).lean();
  const tasks = await ProductivityTask.find({ projectId }).sort({ order: 1 }).lean();
  const folders = await ProductivityFolder.find({ projectId }).sort({ order: 1 }).lean();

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
    folders: folders.map((f) => ({ ...f, id: String(f._id) })),
    tasksByList,
  };
}

export async function moveTask({
  tenantId,
  workspaceId,
  taskId,
  listId,
  order,
  status,
}) {
  const task = await ProductivityTask.findOne({ ...scope(tenantId, workspaceId), _id: taskId });
  if (!task) return null;

  if (listId) {
    const list = await ProductivityList.findOne({ _id: listId, projectId: task.projectId });
    if (!list) return null;
    task.listId = list._id;
    if (status) task.status = status;
    else task.status = list.statusGroup;
  }
  if (order !== undefined) task.order = order;
  if (status) task.status = status;
  await task.save();
  return task.toJSON();
}

/** UTC midnight → end-of-day for one calendar cell (deadlines / project markers). */
function utcDayBounds(d) {
  const dt = new Date(d);
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth();
  const day = dt.getUTCDate();
  const start = new Date(Date.UTC(y, m, day, 0, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, day, 23, 59, 59, 999));
  return { start, end };
}

function overlayDateRange(fromQuery, toQuery) {
  const MS_DAY = 86400000;
  const now = Date.now();
  if (fromQuery && toQuery) {
    return { from: new Date(fromQuery), to: new Date(toQuery) };
  }
  return {
    from: fromQuery != null ? new Date(fromQuery) : new Date(now - 60 * MS_DAY),
    to: toQuery != null ? new Date(toQuery) : new Date(now + 180 * MS_DAY),
  };
}

function serializeMergedCalendarRow(row) {
  const out = { ...row };
  delete out._id;
  out.id = String(out.id ?? out._id);
  if (out.startAt instanceof Date) out.startAt = out.startAt.toISOString();
  if (out.endAt instanceof Date) out.endAt = out.endAt.toISOString();
  if (out.projectId != null) out.projectId = String(out.projectId);
  if (out.taskId != null) out.taskId = String(out.taskId);
  if (out.userId != null) out.userId = String(out.userId);
  return out;
}

/**
 * Stored calendar rows + synthetic rows from tasks (due dates) and projects (created day).
 */
export async function getMergedCustomCalendar({
  tenantId,
  workspaceId,
  viewerId,
  workspaceRole,
  mineOnly,
  from,
  to,
  calendarUserId,
}) {
  const base = { tenantId, workspaceId };
  const calFilter = { ...base };
  if (from || to) {
    calFilter.startAt = {};
    if (from) calFilter.startAt.$gte = new Date(from);
    if (to) calFilter.startAt.$lte = new Date(to);
  }
  if (calendarUserId) {
    calFilter.$or = [{ userId: calendarUserId }, { createdBy: calendarUserId }];
  } else if (mineOnly && viewerId) {
    calFilter.userId = viewerId;
  }

  const storedLean = await ProductivityCalendarEvent.find(calFilter).sort({ startAt: 1 }).lean();
  const existingTaskIds = new Set(
    storedLean.map((e) => (e.taskId ? String(e.taskId) : null)).filter(Boolean),
  );

  const storedEvents = storedLean.map((e) =>
    serializeMergedCalendarRow({
      ...e,
      id: String(e._id),
      calendarSource: "calendar_event",
    }),
  );

  const { from: wFrom, to: wTo } = overlayDateRange(from, to);
  const isLeader = ["owner", "admin", "manager"].includes(workspaceRole ?? "");

  const taskFilter = {
    ...base,
    status: { $ne: "done" },
    $or: [
      { dueDate: { $ne: null, $gte: wFrom, $lte: wTo } },
      {
        $and: [
          { $or: [{ dueDate: null }, { dueDate: { $exists: false } }] },
          { createdAt: { $gte: wFrom, $lte: wTo } },
        ],
      },
    ],
  };

  if (calendarUserId) {
    taskFilter.$or = [
      { assigneeIds: calendarUserId },
      { createdBy: calendarUserId },
    ];
  } else if (mineOnly && viewerId) {
    taskFilter.$or = [
      { assigneeIds: viewerId },
      { createdBy: viewerId },
      { $and: [{ isPersonal: true }, { createdBy: viewerId }] },
    ];
  } else if (!isLeader && viewerId) {
    taskFilter.$or = [{ isPersonal: { $ne: true } }, { createdBy: viewerId }];
  }

  const tasksWithDue = await ProductivityTask.find(taskFilter).lean();
  const projectIds = [...new Set(tasksWithDue.map((t) => String(t.projectId)))];
  const projDocs =
    projectIds.length > 0
      ? await ProductivityProject.find({ _id: { $in: projectIds } })
          .select("name")
          .lean()
      : [];
  const projectNameById = Object.fromEntries(projDocs.map((p) => [String(p._id), p.name]));

  const taskRows = [];
  for (const t of tasksWithDue) {
    if (existingTaskIds.has(String(t._id))) continue;
    const anchor = t.dueDate ? t.dueDate : t.createdAt;
    if (!anchor) continue;
    const bounds = utcDayBounds(anchor);
    const hasDue = Boolean(t.dueDate);
    taskRows.push(
      serializeMergedCalendarRow({
        id: `task-due:${String(t._id)}`,
        title: `Task · ${t.title}`,
        description: String(t.description || "").slice(0, 500),
        startAt: bounds.start,
        endAt: bounds.end,
        eventType: hasDue ? "deadline" : "task",
        priority: t.priority ?? "medium",
        status: t.status ?? "todo",
        allDay: true,
        projectId: t.projectId,
        taskId: t._id,
        projectName: projectNameById[String(t.projectId)] ?? "",
        calendarSource: hasDue ? "task_due" : "task_created",
      }),
    );
  }

  const projectFilter = {
    ...base,
    archived: { $ne: true },
    createdAt: { $gte: wFrom, $lte: wTo },
  };
  const projectsInRange = await ProductivityProject.find(projectFilter).lean();
  const projectRows = projectsInRange.map((p) => {
    const bounds = utcDayBounds(p.createdAt);
    return serializeMergedCalendarRow({
      id: `project-start:${String(p._id)}`,
      title: `Project · ${p.name}`,
      description: String(p.description || "").slice(0, 500),
      startAt: bounds.start,
      endAt: bounds.end,
      eventType: "milestone",
      priority: "medium",
      status: "planned",
      allDay: true,
      projectId: p._id,
      calendarSource: "project_created",
    });
  });

  const merged = [...storedEvents, ...taskRows, ...projectRows];
  merged.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  return merged;
}

function resolveCalendarRange(from, to) {
  const now = new Date();
  const start = from ? new Date(from) : new Date(now.getFullYear(), now.getMonth(), 1);
  const end = to ? new Date(to) : new Date(now.getFullYear(), now.getMonth() + 1, 0);
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  return { from: start, to: end, fromIso: start.toISOString(), toIso: end.toISOString() };
}

/** Team-leader view: merged calendar + daily logs for one member in a date range. */
export async function getMemberCalendarData({
  tenantId,
  workspaceId,
  memberUserId,
  viewerId,
  workspaceRole,
  from,
  to,
}) {
  const memberId = new mongoose.Types.ObjectId(String(memberUserId));
  const range = resolveCalendarRange(from, to);

  const [events, logsLean] = await Promise.all([
    getMergedCustomCalendar({
      tenantId,
      workspaceId,
      viewerId,
      workspaceRole,
      mineOnly: false,
      from: range.fromIso,
      to: range.toIso,
      calendarUserId: memberId,
    }),
    ProductivityDailyLog.find({
      tenantId,
      workspaceId,
      userId: memberId,
      logDate: { $gte: range.from, $lte: range.to },
    })
      .sort({ logDate: -1, createdAt: -1 })
      .lean(),
  ]);

  const projectIds = [...new Set(logsLean.map((l) => l.projectId).filter(Boolean))];
  const projects =
    projectIds.length > 0
      ? await ProductivityProject.find({ _id: { $in: projectIds } }).select("name").lean()
      : [];
  const projectById = Object.fromEntries(projects.map((p) => [String(p._id), p.name]));

  const logs = logsLean.map((l) => ({
    ...l,
    id: String(l._id),
    projectId: l.projectId ? String(l.projectId) : undefined,
    projectName: l.projectId ? projectById[String(l.projectId)] : undefined,
  }));

  return {
    from: range.fromIso,
    to: range.toIso,
    events,
    logs,
    summary: {
      logCount: logs.length,
      eventCount: events.length,
      minutesLogged: logs.reduce((sum, l) => sum + (l.timeSpentMinutes || 0), 0),
    },
  };
}

export async function notifyUser({ tenantId, workspaceId, userId, type, title, body, linkView }) {
  if (!userId) return;
  await ProductivityNotification.create({
    tenantId,
    workspaceId,
    userId,
    type,
    title,
    body,
    linkView,
  });
}
