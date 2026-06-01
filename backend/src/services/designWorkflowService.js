import mongoose from "mongoose";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { DesignProject } from "../models/DesignProject.js";
import { DesignTask } from "../models/DesignTask.js";
import { DesignWorkflowEntry } from "../models/DesignWorkflowEntry.js";
import { DesignWorkflowComment } from "../models/DesignWorkflowComment.js";
import { DesignTaskProgress } from "../models/DesignTaskProgress.js";
import { DesignProjectActivity } from "../models/DesignProjectActivity.js";
import { DesignNotification } from "../models/DesignNotification.js";
import { resolveDesignPersona } from "./designAgencyService.js";
import { createDesignNotification, recordDesignActivity, notifyUsers } from "./designSyncService.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

function mapId(doc) {
  if (!doc) return null;
  const raw = doc.toJSON ? doc.toJSON() : doc;
  const id = raw.id ?? raw._id;
  return { ...raw, id: id != null ? String(id) : undefined };
}

function startOfDay(d) {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d) {
  const x = startOfDay(d);
  x.setUTCDate(x.getUTCDate() + 1);
  return x;
}

function parseRange(query) {
  const now = new Date();
  let from = query.from ? startOfDay(new Date(query.from)) : startOfDay(now);
  let to = query.to ? endOfDay(new Date(query.to)) : endOfDay(now);
  const mode = query.mode || "weekly";
  if (!query.from && !query.to) {
    if (mode === "daily") {
      from = startOfDay(now);
      to = endOfDay(now);
    } else if (mode === "weekly") {
      from = startOfDay(now);
      from.setUTCDate(from.getUTCDate() - 6);
      to = endOfDay(now);
    } else if (mode === "monthly") {
      from = startOfDay(now);
      from.setUTCDate(1);
      to = endOfDay(now);
    }
  }
  return { from, to, mode };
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

function visibilityFilter(persona, userId) {
  if (persona === "administrator" || persona === "project_manager") {
    return {};
  }
  if (persona === "client") {
    return { visibility: "client_visible" };
  }
  if (persona === "marketing") {
    return {
      $or: [
        { userId },
        { visibility: { $in: ["team", "internal", "client_visible"] } },
      ],
    };
  }
  return {
    $or: [{ userId }, { visibility: { $in: ["team", "client_visible"] } }],
  };
}

async function notifyUser({ tenantId, workspaceId, userId, type, title, body, linkKind, linkId }) {
  return createDesignNotification({
    tenantId,
    workspaceId,
    userId,
    type,
    title,
    body,
    linkKind: linkKind ?? "workflow",
    linkId,
  });
}

async function recordActivity(tenantId, workspaceId, actorId, payload) {
  return recordDesignActivity({ tenantId, workspaceId, actorId, ...payload });
}

function enrichEntries(entries, members, projects, tasks) {
  const memberById = Object.fromEntries(members.map((m) => [m.userId, m]));
  const projectById = Object.fromEntries(projects.map((p) => [String(p._id ?? p.id), p]));
  const taskById = Object.fromEntries(tasks.map((t) => [String(t._id ?? t.id), t]));
  return entries.map((e) => {
    const raw = mapId(e);
    const uid = String(e.userId);
    const pid = e.projectId ? String(e.projectId) : null;
    const tid = e.taskId ? String(e.taskId) : null;
    return {
      ...raw,
      userName: memberById[uid]?.name ?? "Member",
      userPersona: memberById[uid]?.persona,
      projectName: pid ? projectById[pid]?.name : undefined,
      taskTitle: tid ? taskById[tid]?.title : undefined,
    };
  });
}

/** GET /workflow/calendar — team + personal calendar data */
export async function getWorkflowCalendar(tenantId, workspaceId, userId, workspaceRole, query) {
  const persona = resolveDesignPersona(workspaceRole);
  const { from, to, mode } = parseRange(query);
  const s = scope(tenantId, workspaceId);

  const vis = visibilityFilter(persona, userId);
  const filter = {
    ...s,
    workDate: { $gte: from, $lt: to },
    ...vis,
  };
  if (query.userId && (persona === "administrator" || persona === "project_manager")) {
    filter.userId = query.userId;
  } else if (persona !== "administrator" && persona !== "project_manager" && !query.userId) {
    // non-PM already scoped by visibilityFilter; optional self-only for "my" views
    if (query.scope === "mine") filter.userId = userId;
  }
  if (query.projectId) filter.projectId = query.projectId;
  if (query.persona) {
    const members = await loadMembers(tenantId, workspaceId);
    const ids = members.filter((m) => m.persona === query.persona).map((m) => m.userId);
    filter.userId = { $in: ids };
  }

  const [entries, members, projects, tasks, comments] = await Promise.all([
    DesignWorkflowEntry.find(filter).sort({ workDate: -1, updatedAt: -1 }).lean(),
    loadMembers(tenantId, workspaceId),
    DesignProject.find({ ...s, archived: false }).select("name color status progress").lean(),
    DesignTask.find(s).select("title status dueDate assigneeIds projectId progressPercent").lean(),
    DesignWorkflowComment.find(s).sort({ createdAt: -1 }).limit(100).lean(),
  ]);

  const enriched = enrichEntries(entries, members, projects, tasks);

  const daysMap = {};
  for (const entry of enriched) {
    const dayKey = startOfDay(entry.workDate).toISOString();
    if (!daysMap[dayKey]) {
      daysMap[dayKey] = {
        date: dayKey,
        entries: [],
        userIds: new Set(),
        completedCount: 0,
        blockedCount: 0,
        totalHours: 0,
      };
    }
    const day = daysMap[dayKey];
    day.entries.push(entry);
    day.userIds.add(entry.userId);
    if (entry.status === "completed") day.completedCount += 1;
    if (entry.status === "blocked") day.blockedCount += 1;
    day.totalHours += entry.workedHours ?? 0;
  }

  const days = Object.values(daysMap).map((d) => ({
    date: d.date,
    entries: d.entries,
    activeUsers: d.userIds.size,
    completedCount: d.completedCount,
    blockedCount: d.blockedCount,
    totalHours: d.totalHours,
  }));

  const activeUserIds = new Set(enriched.map((e) => e.userId));
  const inactiveMembers = members.filter((m) => !activeUserIds.has(m.userId));

  const overdueTasks = tasks.filter(
    (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "done"
  );
  const blockedTasks = tasks.filter((t) => t.status === "blocked");

  return {
    mode,
    from: from.toISOString(),
    to: to.toISOString(),
    persona,
    days,
    entries: enriched,
    members,
    projects: projects.map((p) => mapId(p)),
    tasks: tasks.map((t) => ({
      ...mapId(t),
      projectId: String(t.projectId),
      assigneeIds: (t.assigneeIds ?? []).map(String),
    })),
    comments: comments.map((c) => mapId(c)),
    summary: {
      totalEntries: enriched.length,
      activeUsers: activeUserIds.size,
      inactiveUsers: inactiveMembers.length,
      overdueTasks: overdueTasks.length,
      blockedTasks: blockedTasks.length,
      inactiveMembers: inactiveMembers.map((m) => ({ userId: m.userId, name: m.name })),
    },
  };
}

export async function createWorkflowEntry(tenantId, workspaceId, userId, body) {
  const workDate = startOfDay(body.workDate ? new Date(body.workDate) : new Date());
  const entry = await DesignWorkflowEntry.create({
    ...scope(tenantId, workspaceId),
    userId: body.targetUserId && body.entryType === "pm_note" ? body.targetUserId : userId,
    assignedBy: body.entryType === "pm_note" ? userId : body.assignedBy,
    projectId: body.projectId || undefined,
    taskId: body.taskId || undefined,
    workDate,
    entryType: body.entryType ?? "daily_report",
    title: body.title.trim(),
    description: body.description ?? "",
    progress: Math.min(100, Math.max(0, Number(body.progress) || 0)),
    status: body.status ?? "in_progress",
    blockers: body.blockers ?? "",
    workedHours: Math.max(0, Number(body.workedHours) || 0),
    attachments: body.attachments ?? [],
    notes: body.notes ?? "",
    visibility: body.visibility ?? "team",
  });

  if (body.taskId) {
    await recordTaskProgress(tenantId, workspaceId, userId, {
      taskId: body.taskId,
      progress: entry.progress,
      status: entry.status,
      note: entry.description,
      workedHours: entry.workedHours,
      workflowEntryId: entry._id,
    });
  }

  await recordActivity(tenantId, workspaceId, userId, {
    projectId: entry.projectId,
    taskId: entry.taskId,
    type: entry.entryType === "daily_report" ? "daily_report" : "workflow_entry",
    title: entry.title,
    body: entry.description?.slice(0, 120) ?? "",
  });

  const members = await loadMembers(tenantId, workspaceId);
  const pms = members.filter((m) => m.persona === "project_manager" || m.persona === "administrator");
  await notifyUsers(
    {
      tenantId,
      workspaceId,
      type: "workflow_update",
      title: "New workflow update",
      body: entry.title,
      linkKind: "workflow",
      linkId: String(entry._id),
    },
    pms.map((p) => p.userId).filter((id) => String(id) !== String(userId))
  );

  return mapId(entry);
}

export async function updateWorkflowEntry(tenantId, workspaceId, userId, entryId, body, workspaceRole) {
  const persona = resolveDesignPersona(workspaceRole);
  const entry = await DesignWorkflowEntry.findOne({ ...scope(tenantId, workspaceId), _id: entryId });
  if (!entry) return null;
  if (
    persona !== "administrator" &&
    persona !== "project_manager" &&
    String(entry.userId) !== String(userId)
  ) {
    return null;
  }

  const fields = [
    "title", "description", "progress", "status", "blockers", "workedHours",
    "attachments", "notes", "visibility", "pmReviewStatus", "pmReviewNote",
    "projectId", "taskId",
  ];
  for (const f of fields) {
    if (body[f] !== undefined) entry[f] = body[f];
  }
  if (body.workDate) entry.workDate = startOfDay(new Date(body.workDate));
  await entry.save();

  if (entry.taskId && body.progress !== undefined) {
    await recordTaskProgress(tenantId, workspaceId, userId, {
      taskId: String(entry.taskId),
      progress: entry.progress,
      status: entry.status,
      note: entry.description,
      workedHours: entry.workedHours,
      workflowEntryId: entry._id,
    });
  }

  return mapId(entry);
}

export async function getTeamWorkflow(tenantId, workspaceId, userId, workspaceRole) {
  const calendar = await getWorkflowCalendar(tenantId, workspaceId, userId, workspaceRole, {
    mode: "weekly",
  });
  return {
    days: calendar.days,
    entries: calendar.entries,
    summary: calendar.summary,
    members: calendar.members,
  };
}

export async function listDailyReports(tenantId, workspaceId, userId, workspaceRole, query) {
  const persona = resolveDesignPersona(workspaceRole);
  const s = scope(tenantId, workspaceId);
  const filter = {
    ...s,
    entryType: { $in: ["daily_report", "worklog"] },
    ...visibilityFilter(persona, userId),
  };
  if (persona !== "administrator" && persona !== "project_manager" && query.mine !== "false") {
    filter.userId = userId;
  }
  if (query.userId && (persona === "administrator" || persona === "project_manager")) {
    filter.userId = query.userId;
  }

  const entries = await DesignWorkflowEntry.find(filter).sort({ workDate: -1 }).limit(80).lean();
  const members = await loadMembers(tenantId, workspaceId);
  const projects = await DesignProject.find({ ...s, archived: false }).lean();
  const tasks = await DesignTask.find(s).lean();
  return { reports: enrichEntries(entries, members, projects, tasks) };
}

export async function recordTaskProgress(tenantId, workspaceId, userId, body) {
  const task = await DesignTask.findOne({ ...scope(tenantId, workspaceId), _id: body.taskId });
  if (!task) return null;

  const progress = Math.min(100, Math.max(0, Number(body.progress) ?? task.progressPercent ?? 0));
  const statusMap = {
    started: "todo",
    in_progress: "in_progress",
    waiting_review: "review",
    blocked: "blocked",
    completed: "done",
  };
  const taskStatus = statusMap[body.status] ?? task.status;

  task.progressPercent = progress;
  if (body.status) task.status = taskStatus;
  await task.save();

  const snap = await DesignTaskProgress.create({
    ...scope(tenantId, workspaceId),
    projectId: task.projectId,
    taskId: task._id,
    userId,
    workflowEntryId: body.workflowEntryId,
    progress,
    status: body.status ?? "",
    note: body.note ?? "",
    workedHours: Math.max(0, Number(body.workedHours) || 0),
  });

  await recordActivity(tenantId, workspaceId, userId, {
    projectId: task.projectId,
    taskId: task._id,
    type: "task_progress",
    title: `Task progress: ${task.title}`,
    body: `${progress}%`,
  });

  return { task: mapId(task), progress: mapId(snap) };
}

export async function postWorkflowComment(tenantId, workspaceId, userId, body) {
  const comment = await DesignWorkflowComment.create({
    ...scope(tenantId, workspaceId),
    entryId: body.entryId,
    taskId: body.taskId,
    parentId: body.parentId,
    authorId: userId,
    body: body.body.trim(),
    taggedUserIds: body.taggedUserIds ?? [],
    status: "open",
  });

  const entry = await DesignWorkflowEntry.findById(body.entryId).lean();
  if (entry) {
    const notifyIds = new Set([
      ...(body.taggedUserIds ?? []).map(String),
      String(entry.userId),
    ]);
    for (const uid of notifyIds) {
      if (String(uid) === String(userId)) continue;
      await notifyUser({
        tenantId,
        workspaceId,
        userId: uid,
        type: "workflow_comment",
        title: "Comment on your workflow update",
        body: body.body.slice(0, 80),
        linkId: String(entry._id),
      });
    }
  }

  return mapId(comment);
}

export async function getWorkflowAnalytics(tenantId, workspaceId, userId, workspaceRole) {
  const persona = resolveDesignPersona(workspaceRole);
  if (persona !== "administrator" && persona !== "project_manager") {
    return { stats: {}, charts: {} };
  }

  const s = scope(tenantId, workspaceId);
  const weekAgo = startOfDay(new Date());
  weekAgo.setUTCDate(weekAgo.getUTCDate() - 7);

  const [entries, tasks, members] = await Promise.all([
    DesignWorkflowEntry.find({ ...s, workDate: { $gte: weekAgo } }).lean(),
    DesignTask.find(s).lean(),
    loadMembers(tenantId, workspaceId),
  ]);

  const activeUserIds = new Set(entries.map((e) => String(e.userId)));
  const completedEntries = entries.filter((e) => e.status === "completed").length;
  const totalHours = entries.reduce((sum, e) => sum + (e.workedHours || 0), 0);
  const doneTasks = tasks.filter((t) => t.status === "done").length;
  const overdue = tasks.filter(
    (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "done"
  ).length;

  const hoursByUser = {};
  for (const m of members) {
    hoursByUser[m.userId] = { name: m.name, hours: 0, entries: 0 };
  }
  for (const e of entries) {
    const k = String(e.userId);
    if (!hoursByUser[k]) hoursByUser[k] = { name: "Member", hours: 0, entries: 0 };
    hoursByUser[k].hours += e.workedHours || 0;
    hoursByUser[k].entries += 1;
  }

  return {
    stats: {
      activeUsers: activeUserIds.size,
      teamSize: members.length,
      dailyReports: entries.filter((e) => e.entryType === "daily_report").length,
      completionRate: entries.length
        ? Math.round((completedEntries / entries.length) * 100)
        : 0,
      taskCompletionRate: tasks.length ? Math.round((doneTasks / tasks.length) * 100) : 0,
      overdueTasks: overdue,
      totalHoursWorked: Math.round(totalHours * 10) / 10,
    },
    charts: {
      hoursByUser: Object.values(hoursByUser).map((u) => ({
        label: u.name.split(" ")[0] || u.name,
        value: Math.round(u.hours * 10) / 10,
      })),
      entriesByDay: (() => {
        const byDay = {};
        for (const e of entries) {
          const k = startOfDay(e.workDate).toISOString().slice(0, 10);
          byDay[k] = (byDay[k] ?? 0) + 1;
        }
        return Object.entries(byDay).map(([label, value]) => ({ label, value }));
      })(),
    },
  };
}

/** PM assigns a note/task to a user for a specific day */
export async function assignPmWorkflowNote(tenantId, workspaceId, pmUserId, body) {
  return createWorkflowEntry(tenantId, workspaceId, pmUserId, {
    ...body,
    entryType: "pm_note",
    targetUserId: body.targetUserId,
    visibility: body.visibility ?? "team",
  });
}
