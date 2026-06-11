import path from "path";
import fs from "fs";
import mongoose from "mongoose";
import { HrRecruitment } from "../models/HrRecruitment.js";
import { HrCandidate } from "../models/HrCandidate.js";
import { HrDepartment } from "../models/HrDepartment.js";
import { Tenant } from "../models/Tenant.js";
import { Workspace } from "../models/Workspace.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { ApiError } from "../utils/ApiError.js";
import { notifyUsers } from "./hrSyncService.js";

const HR_UPLOAD_ROOT = path.join(process.cwd(), "uploads", "hr");

function oid(v) {
  if (!v || !mongoose.isValidObjectId(v)) {
    throw ApiError.badRequest("Invalid id");
  }
  return new mongoose.Types.ObjectId(String(v));
}

function formatJob(doc) {
  if (!doc) return doc;
  const { _id, ...rest } = doc;
  return { ...rest, id: String(_id) };
}

function ensureUploadDir(workspaceId) {
  const dir = path.join(HR_UPLOAD_ROOT, String(workspaceId), "careers");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function getPublicJob(jobId) {
  const id = oid(jobId);
  const job = await HrRecruitment.findOne({ _id: id, status: "open" }).lean();
  if (!job) throw ApiError.notFound("Job not found or no longer accepting applications");

  const [tenant, workspace, department] = await Promise.all([
    Tenant.findById(job.tenantId).select("name sector").lean(),
    Workspace.findById(job.workspaceId).select("name").lean(),
    job.departmentId
      ? HrDepartment.findById(job.departmentId).select("name").lean()
      : null,
  ]);

  if (tenant?.sector !== "hr") {
    throw ApiError.notFound("Job not found");
  }

  return {
    job: {
      ...formatJob(job),
      departmentName: department?.name ?? "",
    },
    company: {
      name: tenant?.name ?? "Company",
      workspaceName: workspace?.name ?? "",
    },
  };
}

export async function submitPublicApplication(jobId, req) {
  const id = oid(jobId);
  const job = await HrRecruitment.findOne({ _id: id, status: "open" });
  if (!job) throw ApiError.notFound("Job not found or closed");

  const body = req.body ?? {};
  const fullName = String(body.fullName ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!fullName) throw ApiError.badRequest("Full name is required");
  if (!email) throw ApiError.badRequest("Email is required");

  let resumeUrl = "";
  if (req.file) {
    const dir = ensureUploadDir(job.workspaceId);
    const destName = `${Date.now()}-${req.file.filename}`;
    fs.renameSync(req.file.path, path.join(dir, destName));
    resumeUrl = `/uploads/hr/${job.workspaceId}/careers/${destName}`;
  }

  const candidate = await HrCandidate.create({
    tenantId: job.tenantId,
    workspaceId: job.workspaceId,
    recruitmentId: job._id,
    fullName,
    email,
    phone: String(body.phone ?? "").trim(),
    coverLetter: String(body.coverLetter ?? "").slice(0, 8000),
    stage: "applied",
    resumeUrl,
  });

  const managers = await UserWorkspaceAccess.find({
    tenantId: job.tenantId,
    workspaceId: job.workspaceId,
    workspaceRole: { $in: ["owner", "admin", "manager"] },
  })
    .select("userId")
    .lean();

  await notifyUsers(
    {
      tenantId: job.tenantId,
      workspaceId: job.workspaceId,
      type: "recruitment",
      title: "New job application",
      body: `${fullName} applied for ${job.title}`,
      linkKind: "recruitment",
      linkId: String(job._id),
    },
    managers.map((m) => String(m.userId)),
  );

  return { ok: true, candidateId: String(candidate._id) };
}
