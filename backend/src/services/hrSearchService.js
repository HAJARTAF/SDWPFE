import mongoose from "mongoose";
import { HrEmployee } from "../models/HrEmployee.js";
import { HrPayroll } from "../models/HrPayroll.js";
import { HrRecruitment } from "../models/HrRecruitment.js";
import { HrCandidate } from "../models/HrCandidate.js";
import { HrDocument } from "../models/HrDocument.js";
import { HrMeeting } from "../models/HrMeeting.js";
import { ApiError } from "../utils/ApiError.js";

function oid(v) {
  if (!v || !mongoose.isValidObjectId(v)) return null;
  return new mongoose.Types.ObjectId(String(v));
}

function scope(tenantId, workspaceId) {
  return { tenantId: oid(tenantId), workspaceId: oid(workspaceId) };
}

function escapeRegex(q) {
  return String(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isHrManagerRole(role) {
  return role === "owner" || role === "admin" || role === "manager";
}

/** Tenant-scoped HR search with RBAC filtering. */
export async function searchHrWorkspace(req) {
  const q = String(req.query?.q ?? "").trim();
  if (q.length < 2) {
    return { results: [] };
  }

  const tenantId = req.user.tenantId;
  const workspaceId = req.workspace._id;
  const s = scope(tenantId, workspaceId);
  const role = req.workspaceAccess?.workspaceRole ?? "member";
  const isManager = isHrManagerRole(role);
  const rx = new RegExp(escapeRegex(q), "i");
  const limit = Math.min(Number(req.query?.limit) || 20, 50);
  const results = [];

  if (isManager) {
    const [employees, payrolls, jobs, candidates, documents, meetings] = await Promise.all([
      HrEmployee.find({
        ...s,
        archived: { $ne: true },
        $or: [{ fullName: rx }, { email: rx }, { position: rx }],
      })
        .select("fullName email position status")
        .limit(limit)
        .lean(),
      HrPayroll.find({ ...s, $or: [{ period: rx }, { "lines.employeeName": rx }] })
        .select("period status totalAmount")
        .limit(limit)
        .lean(),
      HrRecruitment.find({ ...s, $or: [{ title: rx }, { location: rx }] })
        .select("title status location")
        .limit(limit)
        .lean(),
      HrCandidate.find({ ...s, $or: [{ fullName: rx }, { email: rx }] })
        .select("fullName email stage recruitmentId")
        .limit(limit)
        .lean(),
      HrDocument.find({ ...s, archived: false, title: rx })
        .select("title docType userId")
        .limit(limit)
        .lean(),
      HrMeeting.find({ ...s, $or: [{ title: rx }, { location: rx }] })
        .select("title scheduledAt meetingType")
        .limit(limit)
        .lean(),
    ]);

    for (const e of employees) {
      results.push({
        kind: "employee",
        id: String(e._id),
        title: e.fullName,
        subtitle: e.position || e.email || "",
        href: "employees",
      });
    }
    for (const p of payrolls) {
      results.push({
        kind: "payroll",
        id: String(p._id),
        title: `Payroll ${p.period}`,
        subtitle: p.status ?? "",
        href: "payroll",
      });
    }
    for (const j of jobs) {
      results.push({
        kind: "job",
        id: String(j._id),
        title: j.title,
        subtitle: j.status ?? "",
        href: "recruitment",
      });
    }
    for (const c of candidates) {
      results.push({
        kind: "candidate",
        id: String(c._id),
        title: c.fullName,
        subtitle: c.stage ?? "",
        href: "recruitment",
      });
    }
    for (const d of documents) {
      results.push({
        kind: "document",
        id: String(d._id),
        title: d.title,
        subtitle: d.docType ?? "",
        href: "documents",
      });
    }
    for (const m of meetings) {
      results.push({
        kind: "meeting",
        id: String(m._id),
        title: m.title,
        subtitle: m.scheduledAt ? new Date(m.scheduledAt).toLocaleString() : "",
        href: "meetings",
      });
    }
  } else {
    const userId = req.user._id;
    const [payrolls, documents, meetings] = await Promise.all([
      HrPayroll.find({ ...s, "lines.userId": userId })
        .select("period status lines")
        .limit(limit)
        .lean(),
      HrDocument.find({ ...s, archived: false, userId, title: rx })
        .select("title docType")
        .limit(limit)
        .lean(),
      HrMeeting.find({ ...s, attendeeUserIds: userId, title: rx })
        .select("title scheduledAt")
        .limit(limit)
        .lean(),
    ]);

    for (const p of payrolls) {
      const line = (p.lines ?? []).find((l) => String(l.userId) === String(userId));
      if (!line || !rx.test(line.employeeName ?? "")) continue;
      results.push({
        kind: "payroll",
        id: String(p._id),
        title: `Payroll ${p.period}`,
        subtitle: line.status ?? "",
        href: "payroll",
      });
    }
    for (const d of documents) {
      results.push({
        kind: "document",
        id: String(d._id),
        title: d.title,
        subtitle: d.docType ?? "",
        href: "documents",
      });
    }
    for (const m of meetings) {
      results.push({
        kind: "meeting",
        id: String(m._id),
        title: m.title,
        subtitle: m.scheduledAt ? new Date(m.scheduledAt).toLocaleString() : "",
        href: "meetings",
      });
    }
  }

  return { results: results.slice(0, limit) };
}

export async function workspaceSearch(req) {
  if (req.tenant?.sector === "hr") {
    return searchHrWorkspace(req);
  }
  throw ApiError.badRequest("Search is not configured for this workspace sector");
}
