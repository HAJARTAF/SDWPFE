import mongoose from "mongoose";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { Conversation } from "../models/Conversation.js";
import { ArchitectureProject } from "../models/ArchitectureProject.js";
import { ArchitectureTask } from "../models/ArchitectureTask.js";
import { ArchitecturePlan } from "../models/ArchitecturePlan.js";
import { ArchitectureCalendarEvent } from "../models/ArchitectureCalendarEvent.js";
import { ArchitectureNotification } from "../models/ArchitectureNotification.js";
import { ProjectUser, PROJECT_ROLES } from "../models/ProjectUser.js";
import { ProjectClientRelation, CLIENT_RELATION_STATUS } from "../models/ProjectClientRelation.js";
import { linkClientToProject, getClientProjectIds } from "./architectureClientService.js";
import { resolveArchitecturePersona } from "./architectTechnicianService.js";
import { ApiError } from "../utils/ApiError.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export function canManageProjects(workspaceRole) {
  return ["owner", "admin", "manager"].includes(workspaceRole);
}

async function assertWorkspaceMemberIds(tenantId, workspaceId, userIds) {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  if (!ids.length) return;
  const rows = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    userId: { $in: ids },
  }).select("userId");
  const found = new Set(rows.map((r) => String(r.userId)));
  const missing = ids.filter((id) => !found.has(id));
  if (missing.length) {
    throw ApiError.badRequest("Some team members are not in this workspace");
  }
}

async function loadUserNames(userIds) {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  if (!ids.length) return {};
  const users = await User.find({ _id: { $in: ids } }).select("name email").lean();
  return Object.fromEntries(users.map((u) => [String(u._id), u.name ?? u.email ?? "User"]));
}

/**
 * Backfill ProjectUser + workflow for projects created before the engine existed
 * (e.g. old seed data). Idempotent.
 */
export async function syncLegacyProjectsToEngine(tenantId, workspaceId) {
  const s = scope(tenantId, workspaceId);
  const projects = await ArchitectureProject.find({ ...s, archived: false });
  for (const p of projects) {
    const existing = await ProjectUser.countDocuments({ projectId: p._id });
    if (existing > 0) continue;

    const createdBy = p.createdBy;
    const upserts = [];
    if (createdBy) {
      upserts.push({ userId: createdBy, projectRole: PROJECT_ROLES.PROJECT_LEAD });
    }
    for (const uid of p.memberIds ?? []) {
      if (createdBy && String(uid) === String(createdBy)) continue;
      upserts.push({ userId: uid, projectRole: PROJECT_ROLES.ARCHITECT });
    }
    for (const uid of p.clientUserIds ?? []) {
      await linkClientToProject({
        tenantId,
        workspaceId,
        projectId: p._id,
        clientId: uid,
        invitedBy: createdBy,
        status: CLIENT_RELATION_STATUS.ACTIVE,
      });
    }
    for (const row of upserts) {
      await ProjectUser.findOneAndUpdate(
        { projectId: p._id, userId: row.userId },
        {
          $setOnInsert: {
            ...s,
            projectId: p._id,
            userId: row.userId,
            projectRole: row.projectRole,
            assignedBy: createdBy,
          },
        },
        { upsert: true }
      );
    }
    await syncProjectMemberArrays(p._id);
    if (!p.workflowStatus) {
      await ArchitectureProject.updateOne({ _id: p._id }, { $set: { workflowStatus: "initialized" } });
    }
  }
}

/** Engine status for dashboards (who starts the system). */
export async function getProjectEngineStatus(tenantId, workspaceId, userId, workspaceRole) {
  await syncLegacyProjectsToEngine(tenantId, workspaceId);
  const canCreate = canManageProjects(workspaceRole);
  const projectCount = await ArchitectureProject.countDocuments({
    ...scope(tenantId, workspaceId),
    archived: false,
  });
  const visibleIds = await getVisibleProjectIds(tenantId, workspaceId, userId, workspaceRole);
  return {
    canCreate,
    totalProjects: projectCount,
    myProjectCount: visibleIds.length,
    needsBootstrap: canCreate && projectCount === 0,
    engineReady: projectCount > 0,
    centralNodeRole: "project_lead",
  };
}

/** IDs of projects the user can see (project engine source of truth). */
export async function getVisibleProjectIds(tenantId, workspaceId, userId, workspaceRole) {
  await syncLegacyProjectsToEngine(tenantId, workspaceId);
  const persona = resolveArchitecturePersona(workspaceRole);
  if (persona === "client") {
    return getClientProjectIds(tenantId, workspaceId, userId);
  }
  if (["principal", "site_lead"].includes(persona)) {
    const rows = await ArchitectureProject.find({ ...scope(tenantId, workspaceId), archived: false })
      .select("_id")
      .lean();
    return rows.map((p) => String(p._id));
  }

  const assignments = await ProjectUser.find({
    ...scope(tenantId, workspaceId),
    userId,
  }).lean();

  if (assignments.length) {
    return [...new Set(assignments.map((a) => String(a.projectId)))];
  }

  const projects = await ArchitectureProject.find({ ...scope(tenantId, workspaceId), archived: false }).lean();
  const uid = String(userId);
  if (persona === "architect" || persona === "intern") {
    return projects
      .filter((p) => !p.memberIds?.length || p.memberIds.map(String).includes(uid))
      .map((p) => String(p._id));
  }
  return projects.map((p) => String(p._id));
}

async function syncProjectMemberArrays(projectId) {
  const rows = await ProjectUser.find({ projectId }).lean();
  const memberIds = rows
    .filter((r) => r.projectRole !== PROJECT_ROLES.CLIENT)
    .map((r) => r.userId);
  const clientRels = await ProjectClientRelation.find({
    projectId,
    status: CLIENT_RELATION_STATUS.ACTIVE,
  }).lean();
  const clientUserIds = clientRels.map((r) => r.clientId);
  await ArchitectureProject.updateOne(
    { _id: projectId },
    { $set: { memberIds, clientUserIds } }
  );
}

async function notifyUsers({ tenantId, workspaceId, userIds, type, title, body, linkKind, linkId }) {
  const unique = [...new Set(userIds.map(String))];
  if (!unique.length) return;
  await ArchitectureNotification.insertMany(
    unique.map((userId) => ({
      tenantId,
      workspaceId,
      userId,
      type,
      title,
      body,
      linkKind: linkKind ?? "project",
      linkId: linkId ?? "",
    }))
  );
}

/**
 * Initialize project workspace: thread, kickoff tasks, calendar, notifications.
 */
async function initializeProjectWorkspace({
  tenantId,
  workspaceId,
  project,
  creatorId,
  team,
  initialDocuments = [],
}) {
  const participantIds = [
    creatorId,
    ...(team.architects ?? []),
    ...(team.technicians ?? []),
    ...(team.clients ?? []),
  ].filter(Boolean);

  const channelKind = `project-${project._id}`;
  const conversation = await Conversation.create({
    tenantId,
    workspaceId,
    type: "group",
    channelKind,
    name: `${project.name} — Project`,
    participants: [...new Set(participantIds.map(String))],
    linkedProjectId: project._id,
    createdBy: creatorId,
  });

  project.conversationId = conversation._id;
  await project.save();

  const internalAssignments = [
    { projectRole: PROJECT_ROLES.PROJECT_LEAD, userId: creatorId },
    ...(team.architects ?? []).map((userId) => ({ projectRole: PROJECT_ROLES.ARCHITECT, userId })),
    ...(team.technicians ?? []).map((userId) => ({ projectRole: PROJECT_ROLES.TECHNICIAN, userId })),
  ];

  for (const a of internalAssignments) {
    await ProjectUser.findOneAndUpdate(
      { projectId: project._id, userId: a.userId },
      {
        $setOnInsert: {
          tenantId,
          workspaceId,
          projectId: project._id,
          userId: a.userId,
          projectRole: a.projectRole,
          assignedBy: creatorId,
        },
      },
      { upsert: true, new: true }
    );
  }

  for (const clientId of team.clients ?? []) {
    await linkClientToProject({
      tenantId,
      workspaceId,
      projectId: project._id,
      clientId,
      invitedBy: creatorId,
      permissions: ["view", "comment", "approve", "download"],
      status: CLIENT_RELATION_STATUS.ACTIVE,
    });
  }

  await ProjectUser.deleteMany({ projectId: project._id, projectRole: PROJECT_ROLES.CLIENT });
  await syncProjectMemberArrays(project._id);

  const start = project.startDate ? new Date(project.startDate) : new Date();
  const end = project.deadline ? new Date(project.deadline) : new Date(start.getTime() + 30 * 86400000);
  const mid = new Date((start.getTime() + end.getTime()) / 2);

  const calendarEvents = [
    {
      title: "Project kickoff",
      startAt: start,
      endAt: new Date(start.getTime() + 2 * 3600000),
      eventType: "meeting",
      audience: "all",
    },
    {
      title: "Design review checkpoint",
      startAt: mid,
      endAt: new Date(mid.getTime() + 3600000),
      eventType: "meeting",
      audience: "architect",
    },
    {
      title: "Client milestone review",
      startAt: new Date(end.getTime() - 7 * 86400000),
      endAt: new Date(end.getTime() - 7 * 86400000 + 3600000),
      eventType: "validation",
      audience: "client",
    },
    {
      title: "Project deadline",
      startAt: end,
      endAt: end,
      eventType: "deadline",
      audience: "all",
    },
  ];

  await ArchitectureCalendarEvent.insertMany(
    calendarEvents.map((e) => ({
      tenantId,
      workspaceId,
      projectId: project._id,
      ...e,
      createdBy: creatorId,
    }))
  );

  const architectId = team.architects?.[0];
  const technicianId = team.technicians?.[0];
  const clientId = team.clients?.[0];

  const defaultTasks = [
    {
      title: "Project kickoff & briefing",
      description: "Align scope, deliverables, and timeline with the team.",
      taskType: "general",
      workflowStatus: "in_progress",
      assigneeIds: [creatorId],
      source: "site_lead",
      dueDate: start,
    },
    {
      title: "Prepare initial plans & technical package",
      description: "Upload floor plans, sections, and baseline technical documents.",
      taskType: "plan_update",
      workflowStatus: "pending",
      assigneeIds: architectId ? [architectId] : [],
      source: "site_lead",
      dueDate: new Date(start.getTime() + 14 * 86400000),
    },
    {
      title: "Site survey & progress baseline",
      description: "Document site conditions and establish progress tracking.",
      taskType: "technical_fix",
      workflowStatus: "pending",
      assigneeIds: technicianId ? [technicianId] : [],
      source: "internal",
      dueDate: new Date(start.getTime() + 10 * 86400000),
    },
    {
      title: "Client milestone validation",
      description: "Review progress and approve upcoming deliverables.",
      taskType: "client_request",
      workflowStatus: "pending",
      assigneeIds: clientId ? [clientId] : [],
      source: "client",
      dueDate: new Date(end.getTime() - 7 * 86400000),
    },
  ];

  await ArchitectureTask.insertMany(
    defaultTasks.map((t) => ({
      tenantId,
      workspaceId,
      projectId: project._id,
      assignedBy: creatorId,
      createdBy: creatorId,
      ...t,
    }))
  );

  for (const doc of initialDocuments) {
    if (!doc?.title?.trim()) continue;
    await ArchitecturePlan.create({
      tenantId,
      workspaceId,
      projectId: project._id,
      title: doc.title.trim(),
      planType: doc.planType ?? "floor_plan",
      fileName: doc.fileName ?? doc.title,
      fileUrl: doc.fileUrl ?? "",
      mimeType: doc.mimeType ?? "application/octet-stream",
      fileSize: doc.fileSize ?? 0,
      versions: [
        {
          version: 1,
          label: "V1",
          fileName: doc.fileName ?? doc.title,
          fileUrl: doc.fileUrl ?? "",
          uploadedBy: creatorId,
        },
      ],
      currentVersion: 1,
      status: "draft",
      uploadedBy: creatorId,
    });
  }

  project.workflowStatus = "active";
  await project.save();

  await notifyUsers({
    tenantId,
    workspaceId,
    userIds: participantIds,
    type: "project_created",
    title: "New project initialized",
    body: `${project.name} is ready — check your tasks and calendar.`,
    linkId: String(project._id),
  });
}

/** POST — create project (project lead / admin only). */
export async function createArchitectureProject({
  tenantId,
  workspaceId,
  userId,
  workspaceRole,
  body,
}) {
  if (!canManageProjects(workspaceRole)) {
    throw ApiError.forbidden("Only project leads and admins can create projects");
  }

  const name = body.name?.trim();
  if (!name) throw ApiError.badRequest("name is required");

  let team = {
    architects: body.team?.architects ?? body.architectIds ?? [],
    technicians: body.team?.technicians ?? body.technicianIds ?? [],
    clients: body.team?.clients ?? body.clientIds ?? [],
  };

  if (Array.isArray(body.members) && body.members.length) {
    team = { architects: [], technicians: [], clients: [] };
    for (const m of body.members) {
      if (!m?.userId) continue;
      const role = m.projectRole ?? m.role;
      if (role === PROJECT_ROLES.ARCHITECT || role === "architect") team.architects.push(m.userId);
      else if (role === PROJECT_ROLES.TECHNICIAN || role === "technician") team.technicians.push(m.userId);
      else if (role === PROJECT_ROLES.CLIENT || role === "client") team.clients.push(m.userId);
    }
  }

  for (const cid of body.clientIds ?? []) {
    if (!team.clients.includes(cid)) team.clients.push(cid);
  }

  const allIds = [userId, ...team.architects, ...team.technicians, ...team.clients];
  await assertWorkspaceMemberIds(tenantId, workspaceId, allIds);

  const project = await ArchitectureProject.create({
    ...scope(tenantId, workspaceId),
    name,
    description: body.description?.trim() ?? "",
    projectType: body.projectType ?? "residential",
    clientName: body.clientName?.trim() ?? "",
    clientEmail: body.clientEmail?.trim() ?? "",
    clientPhone: body.clientPhone?.trim() ?? "",
    location: body.location?.trim() ?? "",
    startDate: body.startDate ? new Date(body.startDate) : new Date(),
    deadline: body.deadline ? new Date(body.deadline) : undefined,
    phase: body.phase ?? "design",
    status: "active",
    progress: 0,
    createdBy: userId,
    memberIds: [userId],
  });

  await initializeProjectWorkspace({
    tenantId,
    workspaceId,
    project,
    creatorId: userId,
    team,
    initialDocuments: body.initialDocuments ?? [],
  });

  return getArchitectureProjectDetail(tenantId, workspaceId, project._id, userId, workspaceRole);
}

export async function listArchitectureProjects(tenantId, workspaceId, userId, workspaceRole) {
  const ids = await getVisibleProjectIds(tenantId, workspaceId, userId, workspaceRole);
  if (!ids.length) return [];

  const projects = await ArchitectureProject.find({
    ...scope(tenantId, workspaceId),
    _id: { $in: ids },
    archived: false,
  })
    .sort({ updatedAt: -1 })
    .lean();

  const [taskCounts, planCounts, teamRows] = await Promise.all([
    ArchitectureTask.aggregate([
      { $match: { workspaceId: new mongoose.Types.ObjectId(workspaceId), projectId: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } } },
      { $group: { _id: "$projectId", count: { $sum: 1 } } },
    ]),
    ArchitecturePlan.aggregate([
      { $match: { workspaceId: new mongoose.Types.ObjectId(workspaceId), projectId: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } } },
      { $group: { _id: "$projectId", count: { $sum: 1 } } },
    ]),
    ProjectUser.find({ projectId: { $in: ids } }).lean(),
  ]);

  const tasksByProject = Object.fromEntries(taskCounts.map((r) => [String(r._id), r.count]));
  const plansByProject = Object.fromEntries(planCounts.map((r) => [String(r._id), r.count]));
  const teamByProject = {};
  for (const row of teamRows) {
    const pid = String(row.projectId);
    if (!teamByProject[pid]) teamByProject[pid] = [];
    teamByProject[pid].push(row);
  }

  const nameById = await loadUserNames(teamRows.map((r) => r.userId));

  return projects.map((p) => ({
    ...p,
    id: String(p._id),
    taskCount: tasksByProject[String(p._id)] ?? 0,
    planCount: plansByProject[String(p._id)] ?? 0,
    team: (teamByProject[String(p._id)] ?? []).map((t) => ({
      ...t,
      id: String(t._id),
      userName: nameById[String(t.userId)],
    })),
  }));
}

export async function getArchitectureProjectDetail(tenantId, workspaceId, projectId, userId, workspaceRole) {
  const visible = await getVisibleProjectIds(tenantId, workspaceId, userId, workspaceRole);
  if (!visible.includes(String(projectId))) {
    throw ApiError.notFound("Project not found");
  }

  const project = await ArchitectureProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
  }).lean();
  if (!project) throw ApiError.notFound("Project not found");

  const [team, tasks, plans, events] = await Promise.all([
    ProjectUser.find({ projectId }).lean(),
    ArchitectureTask.find({ projectId }).sort({ dueDate: 1 }).lean(),
    ArchitecturePlan.find({ projectId }).sort({ updatedAt: -1 }).lean(),
    ArchitectureCalendarEvent.find({ projectId }).sort({ startAt: 1 }).lean(),
  ]);

  const nameById = await loadUserNames([
    ...team.map((t) => t.userId),
    ...tasks.flatMap((t) => [t.assignedBy, ...(t.assigneeIds ?? [])]),
  ]);

  return {
    project: { ...project, id: String(project._id) },
    team: team.map((t) => ({
      ...t,
      id: String(t._id),
      userName: nameById[String(t.userId)],
    })),
    tasks: tasks.map((t) => ({ ...t, id: String(t._id) })),
    plans: plans.map((p) => ({ ...p, id: String(p._id) })),
    events: events.map((e) => ({ ...e, id: String(e._id) })),
  };
}

export async function updateArchitectureProject(tenantId, workspaceId, projectId, workspaceRole, body) {
  if (!canManageProjects(workspaceRole)) {
    throw ApiError.forbidden("Only project leads can update projects");
  }
  const project = await ArchitectureProject.findOne({ ...scope(tenantId, workspaceId), _id: projectId });
  if (!project) throw ApiError.notFound("Project not found");

  const fields = [
    "name", "description", "clientName", "clientEmail", "clientPhone", "location",
    "phase", "status", "progress", "projectType",
  ];
  for (const f of fields) {
    if (body[f] !== undefined) project[f] = body[f];
  }
  if (body.startDate !== undefined) project.startDate = body.startDate ? new Date(body.startDate) : null;
  if (body.deadline !== undefined) project.deadline = body.deadline ? new Date(body.deadline) : null;
  if (body.archived === true) project.archived = true;

  await project.save();
  return project.toJSON();
}

export async function deleteArchitectureProject(tenantId, workspaceId, projectId, workspaceRole) {
  if (!["owner", "admin"].includes(workspaceRole)) {
    throw ApiError.forbidden("Only admins can delete projects");
  }
  const project = await ArchitectureProject.findOneAndDelete({
    ...scope(tenantId, workspaceId),
    _id: projectId,
  });
  if (!project) throw ApiError.notFound("Project not found");

  await Promise.all([
    ProjectUser.deleteMany({ projectId }),
    ArchitectureTask.deleteMany({ projectId }),
    ArchitecturePlan.deleteMany({ projectId }),
    ArchitectureCalendarEvent.deleteMany({ projectId }),
    Conversation.deleteMany({ linkedProjectId: projectId }),
  ]);
  return { ok: true };
}

export async function assignProjectUsers({
  tenantId,
  workspaceId,
  projectId,
  workspaceRole,
  assignerId,
  assignments,
}) {
  if (!canManageProjects(workspaceRole)) {
    throw ApiError.forbidden("Only project leads can assign team members");
  }
  const project = await ArchitectureProject.findOne({ ...scope(tenantId, workspaceId), _id: projectId });
  if (!project) throw ApiError.notFound("Project not found");

  const userIds = assignments.map((a) => a.userId);
  await assertWorkspaceMemberIds(tenantId, workspaceId, userIds);

  for (const { userId, projectRole } of assignments) {
    if (projectRole === PROJECT_ROLES.CLIENT || projectRole === "client") {
      await linkClientToProject({
        tenantId,
        workspaceId,
        projectId,
        clientId: userId,
        invitedBy: assignerId,
        permissions: ["view", "comment", "approve", "download"],
      });
      if (project.conversationId) {
        await Conversation.updateOne(
          { _id: project.conversationId },
          { $addToSet: { participants: userId } }
        );
      }
      continue;
    }
    if (!Object.values(PROJECT_ROLES).includes(projectRole)) {
      throw ApiError.badRequest(`Invalid project role: ${projectRole}`);
    }
    await ProjectUser.findOneAndUpdate(
      { projectId, userId },
      {
        $set: {
          tenantId,
          workspaceId,
          projectId,
          userId,
          projectRole,
          assignedBy: assignerId,
        },
      },
      { upsert: true }
    );

    if (project.conversationId) {
      await Conversation.updateOne(
        { _id: project.conversationId },
        { $addToSet: { participants: userId } }
      );
    }
  }

  await syncProjectMemberArrays(projectId);

  await notifyUsers({
    tenantId,
    workspaceId,
    userIds,
    type: "project_assignment",
    title: "Added to project",
    body: `You were assigned to ${project.name}.`,
    linkId: String(projectId),
  });

  return getArchitectureProjectDetail(tenantId, workspaceId, projectId, assignerId, workspaceRole);
}

export async function createProjectTask({
  tenantId,
  workspaceId,
  projectId,
  workspaceRole,
  creatorId,
  body,
}) {
  if (!canManageProjects(workspaceRole)) {
    throw ApiError.forbidden("Only project leads can create tasks");
  }
  const visible = await getVisibleProjectIds(tenantId, workspaceId, creatorId, workspaceRole);
  if (!visible.includes(String(projectId))) throw ApiError.notFound("Project not found");

  if (!body.title?.trim()) throw ApiError.badRequest("title is required");

  const assigneeIds = body.assigneeIds ?? [];
  if (assigneeIds.length) await assertWorkspaceMemberIds(tenantId, workspaceId, assigneeIds);

  const task = await ArchitectureTask.create({
    tenantId,
    workspaceId,
    projectId,
    title: body.title.trim(),
    description: body.description ?? "",
    taskType: body.taskType ?? "general",
    workflowStatus: body.workflowStatus ?? "pending",
    priority: body.priority ?? "medium",
    dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
    assigneeIds,
    assignedBy: creatorId,
    createdBy: creatorId,
    source: body.source ?? "site_lead",
  });

  if (assigneeIds.length) {
    await notifyUsers({
      tenantId,
      workspaceId,
      userIds: assigneeIds,
      type: "task_assigned",
      title: "New task assigned",
      body: task.title,
      linkKind: "task",
      linkId: String(task._id),
    });
  }

  return task.toJSON();
}

export async function createProjectDocument({
  tenantId,
  workspaceId,
  projectId,
  userId,
  workspaceRole,
  body,
}) {
  const visible = await getVisibleProjectIds(tenantId, workspaceId, userId, workspaceRole);
  if (!visible.includes(String(projectId))) throw ApiError.notFound("Project not found");

  const version = {
    version: 1,
    label: body.versionLabel ?? "V1",
    fileName: body.fileName ?? body.title,
    fileUrl: body.fileUrl ?? "",
    mimeType: body.mimeType ?? "",
    uploadedBy: userId,
  };

  const plan = await ArchitecturePlan.create({
    tenantId,
    workspaceId,
    projectId,
    title: body.title,
    planType: body.planType ?? "floor_plan",
    fileName: body.fileName ?? "",
    fileUrl: body.fileUrl ?? "",
    mimeType: body.mimeType ?? "application/octet-stream",
    fileSize: body.fileSize ?? 0,
    versions: [version],
    currentVersion: 1,
    status: body.status ?? "draft",
    uploadedBy: userId,
  });

  const project = await ArchitectureProject.findById(projectId);
  if (project) {
    const team = await ProjectUser.find({ projectId }).lean();
    await notifyUsers({
      tenantId,
      workspaceId,
      userIds: team.map((t) => t.userId),
      type: "plan_upload",
      title: "New document on project",
      body: `${project.name}: ${plan.title}`,
      linkKind: "plan",
      linkId: String(plan._id),
    });
  }

  return plan.toJSON();
}

export async function createProjectCalendarEvent({
  tenantId,
  workspaceId,
  projectId,
  workspaceRole,
  creatorId,
  body,
}) {
  if (!canManageProjects(workspaceRole)) {
    throw ApiError.forbidden("Only project leads can add calendar events");
  }
  const visible = await getVisibleProjectIds(tenantId, workspaceId, creatorId, workspaceRole);
  if (!visible.includes(String(projectId))) throw ApiError.notFound("Project not found");

  if (!body.title?.trim() || !body.startAt) {
    throw ApiError.badRequest("title and startAt are required");
  }

  const event = await ArchitectureCalendarEvent.create({
    tenantId,
    workspaceId,
    projectId,
    title: body.title.trim(),
    description: body.description ?? "",
    startAt: new Date(body.startAt),
    endAt: body.endAt ? new Date(body.endAt) : new Date(body.startAt),
    eventType: body.eventType ?? "meeting",
    audience: body.audience ?? "all",
    createdBy: creatorId,
  });

  return event.toJSON();
}

/**
 * Calendrier de livraisons et jalons de chantier pour un projet visible.
 */
export async function getProjectCalendar(
  tenantId,
  workspaceId,
  projectId,
  userId,
  workspaceRole
) {
  const visible = await getVisibleProjectIds(tenantId, workspaceId, userId, workspaceRole);
  if (!visible.includes(String(projectId))) {
    throw ApiError.notFound("Project not found");
  }

  const project = await ArchitectureProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
  }).lean();
  if (!project) throw ApiError.notFound("Project not found");

  const [events, tasks] = await Promise.all([
    ArchitectureCalendarEvent.find({ projectId }).sort({ startAt: 1 }).lean(),
    ArchitectureTask.find({ projectId, dueDate: { $ne: null } }).sort({ dueDate: 1 }).lean(),
  ]);

  return {
    projectId: String(projectId),
    projectName: project.name,
    deadline: project.deadline ?? null,
    deliveries: events.map((event) => ({
      id: String(event._id),
      title: event.title,
      description: event.description,
      startAt: event.startAt,
      endAt: event.endAt,
      eventType: event.eventType,
      audience: event.audience,
    })),
    milestones: tasks.map((task) => ({
      id: String(task._id),
      title: task.title,
      dueDate: task.dueDate,
      status: task.status,
      priority: task.priority,
    })),
  };
}
