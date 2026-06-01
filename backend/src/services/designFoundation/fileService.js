import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { DesignFile } from "../../models/DesignFile.js";
import { DesignProject } from "../../models/DesignProject.js";
import { scope, mapId, asObjectId } from "./utils.js";
import { logDesignActivity, notifyDesignUsers, projectStakeholderIds } from "./sync.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_ROOT = path.join(__dirname, "../../../uploads/design");

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export async function listFiles(tenantId, workspaceId, { projectId, folder } = {}) {
  const q = { ...scope(tenantId, workspaceId) };
  if (projectId) q.projectId = asObjectId(projectId);
  if (folder) q.folder = folder;
  const rows = await DesignFile.find(q).sort({ createdAt: -1 }).lean();
  return rows.map((r) => mapId({ ...r, _id: r._id }));
}

export async function upload({
  tenantId,
  workspaceId,
  userId,
  projectId,
  taskId,
  file,
  folder = "general",
}) {
  const pid = asObjectId(projectId);
  const project = await DesignProject.findOne({ _id: pid, ...scope(tenantId, workspaceId) });
  if (!project) throw Object.assign(new Error("Project not found"), { status: 404 });
  if (!file) throw Object.assign(new Error("File is required"), { status: 400 });

  const destDir = path.join(UPLOAD_ROOT, String(workspaceId), String(projectId));
  ensureDir(destDir);

  const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storedName = `${Date.now()}-${safeName}`;
  const destPath = path.join(destDir, storedName);

  if (file.path) {
    fs.renameSync(file.path, destPath);
  } else if (file.buffer) {
    fs.writeFileSync(destPath, file.buffer);
  } else {
    throw Object.assign(new Error("Invalid upload"), { status: 400 });
  }

  const fileUrl = `/uploads/design/${workspaceId}/${projectId}/${storedName}`;

  const latest = await DesignFile.findOne({
    ...scope(tenantId, workspaceId),
    projectId: pid,
    fileName: safeName,
  }).sort({ version: -1 });

  const version = (latest?.version ?? 0) + 1;

  const doc = await DesignFile.create({
    ...scope(tenantId, workspaceId),
    projectId: pid,
    taskId: taskId ? asObjectId(taskId) : undefined,
    uploaderId: userId,
    fileUrl,
    fileName: safeName,
    mimeType: file.mimetype ?? "",
    size: file.size ?? 0,
    folder,
    version,
    previousVersionId: latest?._id,
    approvalStatus: "none",
    downloadable: true,
  });

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "file_uploaded",
    entityType: "file",
    entityId: doc._id,
    projectId: pid,
    newData: mapId(doc),
  });

  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: projectStakeholderIds(project),
    type: "design_ready",
    title: "New file uploaded",
    message: safeName,
    entityType: "file",
    entityId: doc._id,
    projectId: pid,
  });

  return mapId(doc);
}

export async function createVersion(tenantId, workspaceId, userId, fileId, file) {
  const prev = await DesignFile.findOne({
    _id: asObjectId(fileId),
    ...scope(tenantId, workspaceId),
  });
  if (!prev) throw Object.assign(new Error("File not found"), { status: 404 });

  return upload({
    tenantId,
    workspaceId,
    userId,
    projectId: prev.projectId,
    taskId: prev.taskId,
    file,
    folder: prev.folder,
  });
}

export async function preview(tenantId, workspaceId, fileId) {
  const doc = await DesignFile.findOne({
    _id: asObjectId(fileId),
    ...scope(tenantId, workspaceId),
  });
  if (!doc) throw Object.assign(new Error("File not found"), { status: 404 });
  return mapId(doc);
}

export async function downloadMeta(tenantId, workspaceId, fileId) {
  const doc = await preview(tenantId, workspaceId, fileId);
  if (!doc.downloadable) throw Object.assign(new Error("Download not allowed"), { status: 403 });
  return doc;
}

export async function attachComment(tenantId, workspaceId, userId, fileId, { content }) {
  const fid = asObjectId(fileId);
  const doc = await DesignFile.findOne({ _id: fid, ...scope(tenantId, workspaceId) });
  if (!doc) throw Object.assign(new Error("File not found"), { status: 404 });

  doc.comments.push({ authorId: userId, content: content?.trim() });
  await doc.save();

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "file_comment_added",
    entityType: "file",
    entityId: fid,
    projectId: doc.projectId,
    newData: { content },
  });

  return mapId(doc);
}
