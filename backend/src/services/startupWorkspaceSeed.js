import { StartupProject } from "../models/StartupProject.js";
import { StartupRoadmap } from "../models/StartupRoadmap.js";
import { StartupSprint } from "../models/StartupSprint.js";
import { StartupTask } from "../models/StartupTask.js";

/**
 * Idempotent first-load data for empty startup workspaces (no demo noise after first hub hit).
 */
export async function ensureStartupWorkspaceSeed({ tenantId, workspaceId, userId }) {
  const existing = await StartupProject.countDocuments({ tenantId, workspaceId });
  if (existing > 0) return;

  const project = await StartupProject.create({
    tenantId,
    workspaceId,
    title: "Getting Started",
    description: "Rename or split into real products as you ship.",
    category: "product",
    roadmapStage: "mvp",
    status: "planning",
    founderId: userId,
  });

  await StartupRoadmap.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    milestone: "MVP launch readiness",
    description: "First milestone — tune dates and status in Roadmap.",
    status: "planned",
    progress: 0,
  });

  const startDate = new Date();
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + 14);

  const sprint = await StartupSprint.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    sprintName: "Sprint 1 — Foundation",
    startDate,
    endDate,
    sprintGoal: "Core flows and first deliverables",
    sprintStatus: "active",
  });

  await StartupTask.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    sprintId: sprint._id,
    createdBy: userId,
    title: "Define product scope",
    description: "Break down the first slice of buildable work",
    taskType: "feature",
    status: "todo",
    priority: "high",
  });

  await StartupTask.create({
    tenantId,
    workspaceId,
    projectId: project._id,
    sprintId: sprint._id,
    createdBy: userId,
    title: "Ship first iteration",
    description: "End-to-end path for your main user story",
    taskType: "feature",
    status: "backlog",
    priority: "medium",
  });
}
