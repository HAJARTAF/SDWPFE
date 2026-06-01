import mongoose from "mongoose";

export function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export function asObjectId(id) {
  if (!id) return null;
  const str = String(id);
  return mongoose.Types.ObjectId.isValid(str) ? new mongoose.Types.ObjectId(str) : null;
}

export function mapId(doc) {
  if (!doc) return null;
  const raw = doc.toJSON ? doc.toJSON() : doc;
  const id = raw.id ?? raw._id;
  return { ...raw, id: id != null ? String(id) : undefined };
}

export function slugify(text) {
  return String(text ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function startOfUtcDay(d = new Date()) {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

export async function uniqueProjectCode(workspaceId, base) {
  const { DesignProject } = await import("../../models/DesignProject.js");
  const prefix = (base || "PRJ").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "PRJ";
  for (let i = 0; i < 20; i++) {
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const projectCode = `${prefix}-${suffix}`;
    const exists = await DesignProject.exists({ workspaceId, projectCode });
    if (!exists) return projectCode;
  }
  return `${prefix}-${Date.now().toString(36).toUpperCase()}`;
}
