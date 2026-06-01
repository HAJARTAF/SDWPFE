import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { ArchitectureProject } from "../models/ArchitectureProject.js";
import { ArchitecturePlan } from "../models/ArchitecturePlan.js";
import { ArchitectureTask } from "../models/ArchitectureTask.js";
import { ArchitectureRevision } from "../models/ArchitectureRevision.js";
import { ArchitectureSiteUpdate } from "../models/ArchitectureSiteUpdate.js";
import { ArchitectureMaterial } from "../models/ArchitectureMaterial.js";
import { ArchitectureNotification } from "../models/ArchitectureNotification.js";
import { ArchitectureCalendarEvent } from "../models/ArchitectureCalendarEvent.js";
import {
  getVisibleProjectIds,
  canManageProjects,
  getProjectEngineStatus,
} from "./architectureProjectEngineService.js";

const TASK_TYPE_LABELS = {
  plan_update: "Modify floor plan",
  facade: "Update facade",
  render: "Create render",
  dimension: "Revise dimensions",
  technical_fix: "Technical correction",
  client_request: "Client request",
  general: "Technical task",
};

const PLAN_TYPE_LABELS = {
  floor_plan: "Floor plan",
  facade: "Facade",
  section: "Section",
  render: "3D Render",
  technical: "Technical sheet",
  bim_export: "BIM / Revit export",
  other: "Document",
};

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export function resolveArchitecturePersona(workspaceRole) {
  switch (workspaceRole) {
    case "owner":
    case "admin":
      return "principal";
    case "manager":
      return "site_lead";
    case "member":
      return "architect";
    case "teacher":
      return "site_engineer";
    case "viewer":
      return "client";
    case "student":
      return "intern";
    default:
      return "architect";
  }
}

function canEditFiles(persona, permissions) {
  if (["principal", "site_lead", "architect", "site_engineer"].includes(persona)) return true;
  if (permissions?.includes("*") || permissions?.includes("docs:write")) return true;
  return false;
}

async function loadUserNames(userIds) {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  if (!ids.length) return {};
  const users = await User.find({ _id: { $in: ids } }).select("name email").lean();
  return Object.fromEntries(users.map((u) => [String(u._id), u.name ?? u.email ?? "User"]));
}

export async function ensureArchitectureSeed({ tenantId, workspaceId, userId }) {
  const existing = await ArchitectureProject.countDocuments({ ...scope(tenantId, workspaceId) });
  if (existing > 0) return;

  const inWeek = new Date();
  inWeek.setDate(inWeek.getDate() + 7);
  const inThree = new Date();
  inThree.setDate(inThree.getDate() + 3);

  const project = await ArchitectureProject.create({
    tenantId,
    workspaceId,
    name: "Riverside Residence",
    clientName: "Martin Family",
    location: "Lyon — Zone B",
    phase: "construction_documents",
    status: "active",
    progress: 48,
    deadline: inWeek,
    memberIds: [userId],
    createdBy: userId,
  });

  const plan = await ArchitecturePlan.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    title: "Ground floor — layout v3",
    planType: "floor_plan",
    fileName: "ground-floor-v3.dwg",
    fileUrl: "/arch/plans/ground-floor-v3.dwg",
    mimeType: "application/acad",
    fileSize: 4200000,
    currentVersion: 3,
    versions: [
      { version: 1, label: "V1", fileName: "ground-floor-v1.dwg", uploadedBy: userId },
      { version: 2, label: "V2", fileName: "ground-floor-v2.dwg", uploadedBy: userId },
      { version: 3, label: "V3", fileName: "ground-floor-v3.dwg", uploadedBy: userId },
    ],
    status: "in_review",
    uploadedBy: userId,
  });

  await ArchitecturePlan.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    title: "Facade render — south elevation",
    planType: "render",
    fileName: "facade-south.png",
    fileUrl: "/arch/plans/facade-south.png",
    mimeType: "image/png",
    status: "approved",
    uploadedBy: userId,
  });

  const tasks = await ArchitectureTask.insertMany([
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      title: "Revise kitchen dimensions per client",
      description: "Adjust island width + circulation per site lead notes.",
      taskType: "dimension",
      workflowStatus: "in_progress",
      priority: "high",
      dueDate: inThree,
      assigneeIds: [userId],
      assignedBy: userId,
      source: "site_lead",
      planId: plan._id,
      createdBy: userId,
    },
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      title: "Update facade cladding detail",
      taskType: "facade",
      workflowStatus: "pending",
      priority: "medium",
      dueDate: inWeek,
      assigneeIds: [userId],
      source: "revision",
      createdBy: userId,
    },
  ]);

  await ArchitectureRevision.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    planId: plan._id,
    taskId: tasks[0]._id,
    title: "Kitchen layout — validation round 1",
    status: "needs_revision",
    feedback: "Reduce island by 40cm; verify door swing clearance.",
    annotationNotes: "Grid A3–B4",
    assigneeId: userId,
    requestedBy: userId,
    dueDate: inThree,
  });

  await ArchitectureSiteUpdate.insertMany([
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      title: "Foundation pour completed",
      description: "Site team confirmed slab readiness for framing.",
      milestone: "Structure",
      phaseCompleted: "Foundation",
      progressPct: 35,
      updateType: "milestone",
      reportedBy: userId,
    },
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      title: "Weekly site photos",
      description: "North & east elevations progress.",
      progressPct: 48,
      photoUrls: ["/arch/site/week-12-1.jpg", "/arch/site/week-12-2.jpg"],
      updateType: "photo",
      reportedBy: userId,
    },
  ]);

  await ArchitectureMaterial.insertMany([
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      name: "Cladding panels — anthracite",
      category: "facade",
      supplier: "Lyon Facades SA",
      quantity: "120",
      unit: "m²",
      status: "ordered",
      createdBy: userId,
    },
    {
      tenantId,
      workspaceId,
      projectId: project._id,
      name: "Structural steel — main frame",
      category: "structure",
      supplier: "MetalPro",
      quantity: "1",
      unit: "lot",
      status: "delivered",
      createdBy: userId,
    },
  ]);

  await ArchitectureCalendarEvent.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    title: "Plan validation meeting",
    eventType: "validation",
    startAt: inThree,
    endAt: new Date(inThree.getTime() + 3600000),
    location: "Office + Teams",
    audience: "all",
    createdBy: userId,
  });

  await ArchitectureNotification.insertMany([
    {
      tenantId,
      workspaceId,
      userId,
      type: "revision_request",
      title: "Revision requested",
      body: "Kitchen layout — validation round 1",
    },
    {
      tenantId,
      workspaceId,
      userId,
      type: "site_update",
      title: "Site progress update",
      body: "Foundation pour completed — 35%",
    },
  ]);
}

export async function getArchitectHub(tenantId, workspaceId, userId, workspaceRole, permissions = []) {
  const persona = resolveArchitecturePersona(workspaceRole);
  const s = scope(tenantId, workspaceId);
  const uid = String(userId);
  const now = new Date();
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 90);

  const visibleProjectIds = await getVisibleProjectIds(tenantId, workspaceId, userId, workspaceRole);
  const projectFilter =
    visibleProjectIds.length > 0
      ? { ...s, archived: false, _id: { $in: visibleProjectIds } }
      : { ...s, archived: false, _id: { $in: [] } };

  const [projects, plans, tasks, revisions, siteUpdates, materials, events, notifications] =
    await Promise.all([
      ArchitectureProject.find(projectFilter).sort({ updatedAt: -1 }).lean(),
      ArchitecturePlan.find(s).sort({ updatedAt: -1 }).lean(),
      ArchitectureTask.find(s).lean(),
      ArchitectureRevision.find(s).sort({ updatedAt: -1 }).lean(),
      ArchitectureSiteUpdate.find(s).sort({ createdAt: -1 }).limit(30).lean(),
      ArchitectureMaterial.find(s).sort({ name: 1 }).lean(),
      ArchitectureCalendarEvent.find({ ...s, startAt: { $lte: horizon } })
        .sort({ startAt: 1 })
        .lean(),
      ArchitectureNotification.find({ ...s, userId }).sort({ createdAt: -1 }).limit(40).lean(),
    ]);

  const visibleProjects = projects;
  const projectIds = new Set(visibleProjects.map((p) => String(p._id)));
  const filterByProject = (rows) =>
    rows.filter((r) => !r.projectId || projectIds.has(String(r.projectId)));

  const visibleTasks = filterByProject(tasks).filter((t) => {
    if (persona === "architect" || persona === "intern") {
      return !t.assigneeIds?.length || t.assigneeIds.map(String).includes(uid);
    }
    return true;
  });

  const nameById = await loadUserNames([
    uid,
    ...visibleTasks.flatMap((t) => [t.assignedBy, ...(t.assigneeIds ?? [])]),
    ...plans.map((p) => p.uploadedBy),
    ...revisions.flatMap((r) => [r.requestedBy, r.assigneeId]),
    ...siteUpdates.map((u) => u.reportedBy),
  ]);

  const enrichedTasks = visibleTasks.map((t) => {
    const proj = visibleProjects.find((p) => String(p._id) === String(t.projectId));
    return {
      ...t,
      id: String(t._id),
      projectId: String(t.projectId),
      projectName: proj?.name ?? "Project",
      taskTypeLabel: TASK_TYPE_LABELS[t.taskType] ?? t.title,
      assignedByName: t.assignedBy ? nameById[String(t.assignedBy)] : null,
    };
  });

  const editable = canEditFiles(persona, permissions);

  const leadCanManage = canManageProjects(workspaceRole);
  const engine = await getProjectEngineStatus(tenantId, workspaceId, userId, workspaceRole);

  return {
    role: persona,
    capabilities: {
      canEditFiles: editable,
      canUploadPlans: editable,
      canValidate: ["principal", "site_lead", "client"].includes(persona),
      canViewSiteFinancials: false,
      canCreateProjects: leadCanManage,
      canManageProjects: leadCanManage,
    },
    engine,
    meta: {
      dataSource: "mongodb",
      description: "Architecture workspace driven by the project engine",
      projectCount: visibleProjects.length,
      needsProject: engine.needsBootstrap,
    },
    stats: {
      activeProjects: visibleProjects.filter((p) => p.status === "active").length,
      urgentTasks: enrichedTasks.filter(
        (t) => t.dueDate && new Date(t.dueDate) <= new Date(Date.now() + 3 * 86400000) && t.workflowStatus !== "completed"
      ).length,
      pendingValidations: revisions.filter((r) =>
        ["pending", "in_review", "needs_revision"].includes(r.status)
      ).length,
      recentUploads: plans.length,
      unreadNotifications: notifications.filter((n) => !n.readAt).length,
      siteAlerts: siteUpdates.filter((u) => u.updateType === "issue").length,
    },
    widgets: {
      currentProjects: visibleProjects.slice(0, 6).map((p) => ({
        ...p,
        id: String(p._id),
        taskCount: enrichedTasks.filter((t) => String(t.projectId) === String(p._id)).length,
      })),
      technicalTasks: enrichedTasks.slice(0, 8),
      pendingRevisions: filterByProject(revisions)
        .filter((r) => !["approved", "final_approved"].includes(r.status))
        .slice(0, 6)
        .map((r) => ({ ...r, id: String(r._id) })),
      uploadActivity: plans.slice(0, 5).map((p) => ({
        ...p,
        id: String(p._id),
        uploadedByName: nameById[String(p.uploadedBy)],
      })),
      upcomingDeadlines: enrichedTasks
        .filter((t) => t.dueDate)
        .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
        .slice(0, 6),
      siteUpdates: filterByProject(siteUpdates)
        .slice(0, 6)
        .map((u) => ({
          ...u,
          id: String(u._id),
          reportedByName: nameById[String(u.reportedBy)],
        })),
    },
    projects: visibleProjects.map((p) => ({
      ...p,
      id: String(p._id),
      planCount: plans.filter((pl) => String(pl.projectId) === String(p._id)).length,
      taskCount: enrichedTasks.filter((t) => String(t.projectId) === String(p._id)).length,
    })),
    plans: filterByProject(plans).map((p) => ({
      ...p,
      id: String(p._id),
      planTypeLabel: PLAN_TYPE_LABELS[p.planType] ?? p.planType,
      uploadedByName: nameById[String(p.uploadedBy)],
    })),
    tasks: enrichedTasks,
    revisions: filterByProject(revisions).map((r) => ({ ...r, id: String(r._id) })),
    siteUpdates: filterByProject(siteUpdates).map((u) => ({
      ...u,
      id: String(u._id),
      reportedByName: nameById[String(u.reportedBy)],
    })),
    materials: filterByProject(materials).map((m) => ({ ...m, id: String(m._id) })),
    events: filterByProject(events)
      .filter((e) => {
        if (persona === "client") return ["all", "client"].includes(e.audience);
        if (persona === "architect") return ["all", "architect"].includes(e.audience);
        return true;
      })
      .map((e) => ({ ...e, id: String(e._id) })),
    notifications: notifications.map((n) => ({ ...n, id: String(n._id) })),
    planTypeLabels: PLAN_TYPE_LABELS,
    taskTypeLabels: TASK_TYPE_LABELS,
  };
}

export async function updateArchitectTask(tenantId, workspaceId, taskId, body) {
  const task = await ArchitectureTask.findOne({ ...scope(tenantId, workspaceId), _id: taskId });
  if (!task) return null;
  if (body.workflowStatus) task.workflowStatus = body.workflowStatus;
  if (body.notes !== undefined) task.notes = body.notes;
  await task.save();
  return task.toJSON();
}

export async function createArchitectPlan(tenantId, workspaceId, userId, body) {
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
    projectId: body.projectId,
    title: body.title,
    planType: body.planType ?? "floor_plan",
    fileName: body.fileName ?? "",
    fileUrl: body.fileUrl ?? "",
    mimeType: body.mimeType ?? "application/octet-stream",
    fileSize: body.fileSize ?? 0,
    versions: [version],
    currentVersion: 1,
    status: body.status ?? "draft",
    annotations: body.annotations ?? "",
    uploadedBy: userId,
  });

  await ArchitectureNotification.create({
    tenantId,
    workspaceId,
    userId,
    type: "plan_upload",
    title: "New plan uploaded",
    body: plan.title,
    linkKind: "plan",
    linkId: String(plan._id),
  });

  return plan.toJSON();
}

export async function patchRevision(tenantId, workspaceId, revisionId, body) {
  const rev = await ArchitectureRevision.findOne({ ...scope(tenantId, workspaceId), _id: revisionId });
  if (!rev) return null;
  if (body.status) rev.status = body.status;
  if (body.feedback !== undefined) rev.feedback = body.feedback;
  if (body.annotationNotes !== undefined) rev.annotationNotes = body.annotationNotes;
  await rev.save();
  return rev.toJSON();
}

export async function markArchitectureNotificationsRead(tenantId, workspaceId, userId, ids) {
  const filter = { ...scope(tenantId, workspaceId), userId, readAt: null };
  if (ids?.length) filter._id = { $in: ids };
  await ArchitectureNotification.updateMany(filter, { $set: { readAt: new Date() } });
}
