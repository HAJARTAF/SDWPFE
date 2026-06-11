import mongoose from "mongoose";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";
import { Workspace } from "../models/Workspace.js";
import { Invitation } from "../models/Invitation.js";
import { Conversation } from "../models/Conversation.js";
import { Tenant } from "../models/Tenant.js";
import { HrDepartment } from "../models/HrDepartment.js";
import { HrEmployee } from "../models/HrEmployee.js";
import { HrEmployeeArchive } from "../models/HrEmployeeArchive.js";
import { HrAttendance } from "../models/HrAttendance.js";
import { HrLeaveRequest } from "../models/HrLeaveRequest.js";
import { HrPayroll } from "../models/HrPayroll.js";
import { HrContract } from "../models/HrContract.js";
import { HrEvaluation } from "../models/HrEvaluation.js";
import { HrRecruitment } from "../models/HrRecruitment.js";
import { HrCandidate } from "../models/HrCandidate.js";
import { HrTask } from "../models/HrTask.js";
import { HrAnnouncement } from "../models/HrAnnouncement.js";
import { HrNotification } from "../models/HrNotification.js";
import { HrDocument } from "../models/HrDocument.js";
import { HrMeeting } from "../models/HrMeeting.js";
import { HrRequest } from "../models/HrRequest.js";
import { HrAuditEvent } from "../models/HrAuditEvent.js";
import { ApiError } from "../utils/ApiError.js";
import { extractFirstUrl } from "../utils/extractUrl.js";
import { env } from "../config/env.js";
import { ROLES } from "../utils/roles.js";
import {
  ALL_WORKSPACE_ROLES,
  WORKSPACE_ROLES,
  DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE,
  PERMISSIONS,
} from "../utils/permissions.js";
import { getSectorDashboardVisibility } from "../utils/sectorDashboard.js";
import { getDefaultResponsibilities } from "../utils/responsibilities.js";
import {
  scope,
  createHrNotification,
  notifyWorkspaceRoles,
  notifyUsers,
  getHrPersona,
  isHrManagerRole,
} from "./hrSyncService.js";
import { resolveNotificationDetail } from "./hrNotificationDetailService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HR_UPLOAD_ROOT = path.join(__dirname, "../../uploads/hr");

function s(tenantId, workspaceId) {
  return scope(tenantId, workspaceId);
}

function actorId(req) {
  return req.user._id;
}

async function recordAuditEvent(req, payload) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  try {
    await HrAuditEvent.create({
      tenantId,
      workspaceId,
      actorUserId: actorId(req),
      action: payload.action,
      entityKind: payload.entityKind,
      entityId: payload.entityId ? String(payload.entityId) : "",
      before: payload.before,
      after: payload.after,
      meta: payload.meta,
    });
  } catch (err) {
    // Audit logging must never break product flows.
    // eslint-disable-next-line no-console
    console.warn("[hr] audit event write failed:", err?.message ?? err);
  }
}

function workspaceRole(req) {
  return req.effectiveAccess?.workspaceRole ?? req.workspaceAccess?.workspaceRole ?? "member";
}

function oid(id) {
  if (!id || !mongoose.isValidObjectId(id)) throw ApiError.badRequest("Invalid id");
  return id;
}

function formatLeanDoc(doc) {
  if (!doc) return doc;
  const raw = doc?.toJSON ? doc.toJSON() : { ...doc };
  const id = raw.id ?? (raw._id != null ? String(raw._id) : undefined);
  const { _id, __v, ...rest } = raw;
  return id != null ? { ...rest, id } : { ...rest };
}

function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function assertHrManager(req) {
  if (!isHrManagerRole(workspaceRole(req))) {
    throw ApiError.forbidden("HR manager access required");
  }
}

async function getEmployeeForUser(req, userId = actorId(req)) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const row = await HrEmployee.findOne({ ...s(tenantId, workspaceId), userId }).lean();
  return row;
}

async function requireEmployeeForUser(req, userId = actorId(req)) {
  const row = await getEmployeeForUser(req, userId);
  if (!row) throw ApiError.notFound("Employee profile not found for this user");
  return row;
}

/** Create a minimal employee profile for workspace members who clock in before HR adds them manually. */
async function ensureEmployeeForUserId(req, userId) {
  const existing = await getEmployeeForUser(req, userId);
  if (existing) return existing;

  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const access = await UserWorkspaceAccess.findOne({ tenantId, workspaceId, userId }).lean();
  if (!access) {
    throw ApiError.badRequest("User is not a member of this workspace");
  }

  const user = await User.findById(userId).select("name email").lean();
  try {
    const doc = await HrEmployee.create({
      tenantId,
      workspaceId,
      userId,
      fullName: user?.name ?? "Employee",
      email: user?.email ?? "",
      status: "active",
      hireDate: new Date(),
    });
    return doc;
  } catch (err) {
    if (err?.code === 11000) {
      const again = await getEmployeeForUser(req, userId);
      if (again) return again;
    }
    throw err;
  }
}

async function ensureEmployeeForUser(req, userId = actorId(req)) {
  const isSelf = String(userId) === String(actorId(req));
  if (!isSelf && !isHrManagerRole(workspaceRole(req))) {
    throw ApiError.forbidden("Not allowed to manage this employee profile");
  }
  return ensureEmployeeForUserId(req, userId);
}

function periodKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function resolvePayrollPeriod(body = {}) {
  if (body.period) return String(body.period).trim();
  const month = Number(body.month);
  const year = Number(body.year);
  if (month >= 1 && month <= 12 && year >= 2000 && year <= 2100) {
    return `${year}-${String(month).padStart(2, "0")}`;
  }
  return periodKey();
}

function payrollLineNet(base, bonus, overtime, deductions, taxes) {
  return Math.max(0, base + bonus + overtime - deductions - taxes);
}

function publicJobUrl(jobId) {
  return `${env.appPublicUrl}/careers/${jobId}`;
}

async function enrichMeetings(rows) {
  const allUserIds = [
    ...new Set(rows.flatMap((r) => (r.attendeeUserIds ?? []).map((id) => String(id)))),
  ];
  const users =
    allUserIds.length > 0
      ? await User.find({ _id: { $in: allUserIds.map((id) => oid(id)) } })
          .select("name")
          .lean()
      : [];
  const nameById = new Map(users.map((u) => [String(u._id), u.name]));
  return rows.map((r) => ({
    ...formatLeanDoc(r),
    attendeeNames: (r.attendeeUserIds ?? []).map((id) => nameById.get(String(id)) ?? "Member"),
  }));
}

// ——— Hub ———

export async function getHrHub(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const { ensureHrWorkspaceSeed } = await import("./hrWorkspaceSeed.js");
  await ensureHrWorkspaceSeed({ tenantId, workspaceId });
  const role = workspaceRole(req);
  const persona = getHrPersona(role);
  const isManager = persona === "hr_manager";
  const today = startOfDay();

  const employeeFilter = { ...s(tenantId, workspaceId) };
  if (!isManager) {
    employeeFilter.userId = actorId(req);
  }

  const [
    employees,
    departments,
    pendingLeaves,
    pendingRequests,
    notifications,
    announcements,
    meetings,
    contractsExpiring,
  ] = await Promise.all([
    HrEmployee.find(isManager ? { ...s(tenantId, workspaceId) } : employeeFilter)
      .sort({ fullName: 1 })
      .limit(isManager ? 500 : 1)
      .lean(),
    HrDepartment.find({ ...s(tenantId, workspaceId) }).sort({ name: 1 }).lean(),
    isManager
      ? HrLeaveRequest.find({ ...s(tenantId, workspaceId), status: "pending" })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
      : HrLeaveRequest.find({ ...s(tenantId, workspaceId), userId: actorId(req) })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean(),
    isManager
      ? HrRequest.find({ ...s(tenantId, workspaceId), status: { $in: ["pending", "in_review"] } })
          .sort({ priority: -1, createdAt: -1 })
          .limit(50)
          .lean()
      : HrRequest.find({ ...s(tenantId, workspaceId), userId: actorId(req) })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean(),
    HrNotification.find({ ...s(tenantId, workspaceId), userId: actorId(req), readAt: null })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
    HrAnnouncement.find({ ...s(tenantId, workspaceId) })
      .sort({ pinned: -1, publishedAt: -1 })
      .limit(15)
      .lean(),
    HrMeeting.find({
      ...s(tenantId, workspaceId),
      scheduledAt: { $gte: today },
      ...(isManager ? {} : { attendeeUserIds: actorId(req) }),
    })
      .sort({ scheduledAt: 1 })
      .limit(15)
      .lean(),
    isManager
      ? HrContract.find({
          ...s(tenantId, workspaceId),
          status: "active",
          endDate: { $lte: new Date(Date.now() + 30 * 86400000), $gte: today },
        })
          .limit(20)
          .lean()
      : [],
  ]);

  const activeEmployees = isManager
    ? employees.filter((e) => e.status === "active").length
    : employees[0]?.status === "active"
      ? 1
      : 0;

  const todayAttendance = await HrAttendance.find({
    ...s(tenantId, workspaceId),
    date: { $gte: today, $lte: endOfDay() },
    ...(isManager ? {} : { userId: actorId(req) }),
  }).lean();

  const presentToday = todayAttendance.filter((a) =>
    ["present", "late", "remote", "half_day"].includes(a.status),
  ).length;
  const onLeaveToday = todayAttendance.filter((a) => a.status === "on_leave").length;

  const currentPeriod = periodKey();
  const payroll = await HrPayroll.findOne({ ...s(tenantId, workspaceId), period: currentPeriod }).lean();

  const myEmployee = !isManager ? employees[0] : await getEmployeeForUser(req, actorId(req));

  const recentPayrollLine =
    !isManager && myEmployee
      ? (
          await HrPayroll.find({ ...s(tenantId, workspaceId), "lines.userId": actorId(req) })
            .sort({ createdAt: -1 })
            .limit(1)
            .lean()
        )[0]?.lines?.find((l) => String(l.userId) === String(actorId(req)))
      : null;

  const tasks = await HrTask.find({
    ...s(tenantId, workspaceId),
    assignedTo: actorId(req),
    status: { $ne: "done" },
  })
    .sort({ dueDate: 1 })
    .limit(20)
    .lean();

  const birthdays = isManager
    ? employees
        .filter((e) => e.dateOfBirth)
        .map((e) => ({
          id: String(e._id),
          fullName: e.fullName,
          dateOfBirth: e.dateOfBirth,
        }))
        .slice(0, 12)
    : [];

  const analytics = isManager ? await buildHrAnalytics(tenantId, workspaceId) : null;

  return {
    persona,
    workspaceRole: role,
    overview: {
      totalEmployees: isManager ? employees.length : 1,
      activeEmployees,
      presentToday,
      absentToday: isManager
        ? Math.max(0, activeEmployees - presentToday - onLeaveToday)
        : todayAttendance[0]?.status === "absent"
          ? 1
          : 0,
      onLeaveToday,
      pendingLeaveRequests: pendingLeaves.length,
      pendingRequests: pendingRequests.length,
      payrollThisMonth: payroll?.totalAmount ?? 0,
      contractsExpiringSoon: contractsExpiring.length,
    },
    employees: employees.map(formatLeanDoc),
    departments: departments.map(formatLeanDoc),
    pendingLeaves: pendingLeaves.map(formatLeanDoc),
    pendingRequests: pendingRequests.map(formatLeanDoc),
    notifications: notifications.map(formatLeanDoc),
    announcements: announcements.map(formatLeanDoc),
    meetings: meetings.map(formatLeanDoc),
    contractsExpiring: contractsExpiring.map(formatLeanDoc),
    todayAttendance: todayAttendance.map(formatLeanDoc),
    myEmployee: myEmployee ? formatLeanDoc(myEmployee) : null,
    recentPayrollLine: recentPayrollLine ? formatLeanDoc(recentPayrollLine) : null,
    tasks: tasks.map(formatLeanDoc),
    birthdays,
    analytics,
  };
}

async function buildHrAnalytics(tenantId, workspaceId) {
  const sc = s(tenantId, workspaceId);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);

  const [employees, attendance, leaves, payrolls, recruitments, candidates] = await Promise.all([
    HrEmployee.find(sc).select("status departmentId hireDate performanceScore").lean(),
    HrAttendance.find({ ...sc, date: { $gte: thirtyDaysAgo } }).lean(),
    HrLeaveRequest.find({ ...sc, createdAt: { $gte: thirtyDaysAgo } }).lean(),
    HrPayroll.find(sc).sort({ period: -1 }).limit(12).lean(),
    HrRecruitment.find(sc).lean(),
    HrCandidate.find(sc).lean(),
  ]);

  const byDept = {};
  for (const e of employees) {
    const key = e.departmentId ? String(e.departmentId) : "unassigned";
    byDept[key] = (byDept[key] ?? 0) + 1;
  }

  const attendanceByStatus = {};
  for (const a of attendance) {
    attendanceByStatus[a.status] = (attendanceByStatus[a.status] ?? 0) + 1;
  }

  const leaveByStatus = {};
  for (const l of leaves) {
    leaveByStatus[l.status] = (leaveByStatus[l.status] ?? 0) + 1;
  }

  const pipeline = {};
  for (const c of candidates) {
    pipeline[c.stage] = (pipeline[c.stage] ?? 0) + 1;
  }

  return {
    departmentCounts: byDept,
    attendanceByStatus,
    leaveByStatus,
    payrollTrend: payrolls.map((p) => ({ period: p.period, total: p.totalAmount, status: p.status })),
    openPositions: recruitments.filter((r) => r.status === "open").length,
    recruitmentPipeline: pipeline,
    avgPerformance:
      employees.length > 0
        ? Math.round(
            employees.reduce((sum, e) => sum + (e.performanceScore ?? 0), 0) / employees.length,
          )
        : 0,
  };
}

// ——— Employees ———

export async function listEmployees(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const { status, departmentId, forEvaluation } = req.query;
  const forEval =
    forEvaluation === "1" || forEvaluation === "true" || forEvaluation === true;
  if (forEval) {
    const members = await UserWorkspaceAccess.find({
      tenantId,
      workspaceId,
      workspaceRole: "member",
    })
      .select("userId")
      .lean();
    await Promise.all(members.map((m) => ensureEmployeeForUserId(req, m.userId)));
  }
  const filter = { ...s(tenantId, workspaceId) };
  if (req.query.includeArchived !== "1" && req.query.includeArchived !== "true") {
    filter.archived = { $ne: true };
  }
  if (status) filter.status = status;
  if (departmentId) filter.departmentId = oid(departmentId);
  const rows = await HrEmployee.find(filter).sort({ fullName: 1 }).lean();
  return rows.map(formatLeanDoc);
}

export async function createEmployee(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const userId = oid(body.userId);
  const access = await UserWorkspaceAccess.findOne({ tenantId, workspaceId, userId }).lean();
  if (!access) throw ApiError.badRequest("User must be a workspace member");
  const exists = await HrEmployee.exists({ ...s(tenantId, workspaceId), userId });
  if (exists) throw ApiError.conflict("Employee profile already exists for this user");

  const user = await User.findById(userId).select("name email").lean();
  const doc = await HrEmployee.create({
    tenantId,
    workspaceId,
    userId,
    fullName: body.fullName ?? user?.name ?? "Employee",
    email: body.email ?? user?.email ?? "",
    phone: body.phone ?? "",
    address: body.address ?? "",
    position: body.position ?? "",
    departmentId: body.departmentId ? oid(body.departmentId) : undefined,
    managerUserId: body.managerUserId ? oid(body.managerUserId) : undefined,
    contractType: body.contractType ?? "permanent",
    baseSalary: Number(body.baseSalary) || 0,
    monthlyBonus: Number(body.monthlyBonus) || 0,
    monthlyDeductions: Number(body.monthlyDeductions) || 0,
    currency: body.currency ?? "USD",
    paymentNotes: body.paymentNotes ?? "",
    hireDate: body.hireDate ? new Date(body.hireDate) : new Date(),
    status: body.status ?? "active",
    photoUrl: body.photoUrl ?? "",
    emergencyContact: body.emergencyContact ?? {},
    leaveBalance: body.leaveBalance ?? undefined,
    dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : undefined,
  });

  await createHrNotification({
    tenantId,
    workspaceId,
    userId,
    type: "employee_profile",
    title: "HR profile created",
    body: "Your employee profile has been set up by HR.",
    linkKind: "profile",
    linkId: doc.id,
  });

  await recordAuditEvent(req, {
    action: "employee.create",
    entityKind: "HrEmployee",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
    meta: { userId: String(userId) },
  });

  return formatLeanDoc(doc);
}

function canIssueHrInvite(req) {
  if (req.isWorkspaceImplicit) return true;
  if (req.user?.role === ROLES.SUPER_ADMIN || req.user?.role === ROLES.ADMIN) return true;
  const perms = req.effectiveAccess?.permissions ?? req.workspaceAccess?.permissions ?? [];
  if (perms.includes("*") || perms.includes(PERMISSIONS.WORKSPACE_INVITE)) return true;
  return isHrManagerRole(workspaceRole(req));
}

async function ensureWorkspaceMembershipForHr(req, userId, wsRole) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const existing = await UserWorkspaceAccess.findOne({ tenantId, workspaceId, userId }).lean();
  if (existing) return existing;

  if (!isHrManagerRole(workspaceRole(req)) && !req.isWorkspaceImplicit) {
    throw ApiError.forbidden("HR manager access required to add workspace members");
  }

  const tenant = await Tenant.findById(tenantId).select("sector").lean();
  const sector = tenant?.sector ?? "hr";
  const dashboardVisibility = getSectorDashboardVisibility(sector, wsRole);

  const access = await UserWorkspaceAccess.create({
    tenantId,
    userId,
    workspaceId,
    workspaceRole: wsRole,
    permissions: DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[wsRole] ?? [],
    dashboardVisibility,
    responsibilities: getDefaultResponsibilities(sector, wsRole),
    invitedBy: actorId(req),
  });

  await Conversation.updateOne(
    { workspaceId, type: "workspace" },
    { $addToSet: { participants: userId } },
  );

  return access;
}

function hrProfileFromBody(body) {
  return {
    fullName: String(body.fullName ?? "").trim(),
    position: String(body.position ?? "").trim(),
    baseSalary: Number(body.baseSalary) || 0,
    monthlyBonus: Number(body.monthlyBonus) || 0,
    monthlyDeductions: Number(body.monthlyDeductions) || 0,
    currency: String(body.currency ?? "USD").trim() || "USD",
    paymentNotes: String(body.paymentNotes ?? "").trim(),
  };
}

function parseProvisionPassword(body) {
  const raw = body.password;
  if (raw == null || raw === "") return "";
  return String(raw);
}

async function setUserPassword(userId, password) {
  if (!password || password.length < 8) {
    throw ApiError.badRequest("Password must be at least 8 characters");
  }
  const user = await User.findById(userId).select("+password");
  if (!user) throw ApiError.notFound("User not found");
  user.password = password;
  await user.save();
}

async function createHrEmployeeRecord(req, { tenantId, workspaceId, userId, email, displayName, profile, body }) {
  const doc = await HrEmployee.create({
    tenantId,
    workspaceId,
    userId,
    fullName: displayName,
    email,
    phone: body.phone ?? "",
    address: body.address ?? "",
    position: profile.position,
    contractType: body.contractType ?? "permanent",
    baseSalary: profile.baseSalary,
    monthlyBonus: profile.monthlyBonus,
    monthlyDeductions: profile.monthlyDeductions,
    currency: profile.currency,
    paymentNotes: profile.paymentNotes,
    hireDate: body.hireDate ? new Date(body.hireDate) : new Date(),
    status: body.status ?? "active",
  });

  await createHrNotification({
    tenantId,
    workspaceId,
    userId,
    type: "employee_profile",
    title: "HR profile created",
    body: "Your employee profile has been set up by HR.",
    linkKind: "profile",
    linkId: doc.id,
  });

  await recordAuditEvent(req, {
    action: "employee.provision",
    entityKind: "HrEmployee",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
    meta: { userId: String(userId), mode: "added" },
  });

  return doc;
}

/**
 * Add an employee with HR profile. Existing tenant users are linked immediately;
 * new emails get a full account (password required) plus workspace + payroll record.
 */
export async function provisionEmployee(req) {
  assertHrManager(req);
  const body = req.body ?? {};
  const email = String(body.email ?? "")
    .toLowerCase()
    .trim();
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw ApiError.badRequest("Valid email is required");
  }

  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const wsRole =
    body.workspaceRole && ALL_WORKSPACE_ROLES.includes(body.workspaceRole)
      ? body.workspaceRole
      : WORKSPACE_ROLES.MEMBER;
  const profile = hrProfileFromBody(body);
  const displayName = profile.fullName || email.split("@")[0];
  const password = parseProvisionPassword(body);

  const tenantUser = await User.findOne({ email, tenantId }).select("_id name email").lean();

  if (tenantUser) {
    await ensureWorkspaceMembershipForHr(req, tenantUser._id, wsRole);
    const exists = await HrEmployee.exists({
      ...s(tenantId, workspaceId),
      userId: tenantUser._id,
    });
    if (exists) throw ApiError.conflict("An employee profile already exists for this email");

    if (password) {
      await setUserPassword(tenantUser._id, password);
    }

    const doc = await createHrEmployeeRecord(req, {
      tenantId,
      workspaceId,
      userId: tenantUser._id,
      email,
      displayName: displayName || tenantUser.name || "Employee",
      profile,
      body,
    });

    return {
      mode: "added",
      invited: false,
      employee: formatLeanDoc(doc),
      passwordSet: Boolean(password),
    };
  }

  if (await User.findOne({ email }).select("_id")) {
    throw ApiError.conflict(
      "This email is already registered outside your organization. They must use another email.",
    );
  }

  if (!canIssueHrInvite(req)) {
    throw ApiError.forbidden("You are not allowed to invite new users. Contact your tenant admin.");
  }

  if (password.length >= 8) {
    const tenant = await Tenant.findById(tenantId).select("sector").lean();
    if (tenant?.sector === "startup") {
      const { assertStartupMemberCapacity } = await import("../utils/startupWorkspaceLimits.js");
      await assertStartupMemberCapacity(workspaceId, { newRole: wsRole });
    }

    let newUser;
    try {
      newUser = await User.create({
        name: displayName,
        email,
        password,
        role: ROLES.CONTRIBUTOR,
        tenantId,
      });
    } catch (err) {
      if (err?.name === "ValidationError" && err.errors?.email) {
        throw ApiError.badRequest(err.errors.email.message || "Invalid email");
      }
      throw err;
    }

    await ensureWorkspaceMembershipForHr(req, newUser._id, wsRole);
    await Invitation.deleteMany({ tenantId, email, status: "pending" });

    const doc = await createHrEmployeeRecord(req, {
      tenantId,
      workspaceId,
      userId: newUser._id,
      email,
      displayName,
      profile,
      body,
    });

    return {
      mode: "added",
      invited: false,
      employee: formatLeanDoc(doc),
      passwordSet: true,
      accountCreated: true,
    };
  }

  throw ApiError.badRequest(
    "Password is required for new employees (minimum 8 characters) so they can sign in",
  );
}

export async function updateEmployee(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const employeeId = oid(req.params.employeeId);
  const doc = await HrEmployee.findOne({ _id: employeeId, ...s(tenantId, workspaceId) });
  if (!doc) throw ApiError.notFound("Employee not found");

  const before = formatLeanDoc(doc);
  const body = req.body ?? {};
  const fields = [
    "fullName",
    "email",
    "phone",
    "address",
    "position",
    "contractType",
    "baseSalary",
    "monthlyBonus",
    "monthlyDeductions",
    "currency",
    "paymentNotes",
    "status",
    "photoUrl",
    "performanceScore",
  ];
  for (const f of fields) {
    if (body[f] !== undefined) doc[f] = body[f];
  }
  if (body.baseSalary !== undefined) doc.baseSalary = Math.max(0, Number(body.baseSalary) || 0);
  if (body.monthlyBonus !== undefined) doc.monthlyBonus = Math.max(0, Number(body.monthlyBonus) || 0);
  if (body.monthlyDeductions !== undefined) {
    doc.monthlyDeductions = Math.max(0, Number(body.monthlyDeductions) || 0);
  }
  if (body.departmentId !== undefined) doc.departmentId = body.departmentId ? oid(body.departmentId) : null;
  if (body.managerUserId !== undefined) doc.managerUserId = body.managerUserId ? oid(body.managerUserId) : null;
  if (body.hireDate) doc.hireDate = new Date(body.hireDate);
  if (body.dateOfBirth) doc.dateOfBirth = new Date(body.dateOfBirth);
  if (body.emergencyContact) doc.emergencyContact = body.emergencyContact;
  if (body.leaveBalance) doc.leaveBalance = { ...doc.leaveBalance?.toObject?.() ?? doc.leaveBalance, ...body.leaveBalance };

  await doc.save();

  if (doc.userId) {
    await notifyUsers(
      {
        tenantId,
        workspaceId,
        type: "employee",
        title: "Employee profile updated",
        body: "Your HR employee record was updated.",
        linkKind: "profile",
        linkId: String(doc._id),
      },
      [String(doc.userId)],
    );
  }

  await recordAuditEvent(req, {
    action: "employee.update",
    entityKind: "HrEmployee",
    entityId: employeeId,
    before,
    after: formatLeanDoc(doc),
  });
  return formatLeanDoc(doc);
}

export async function getEmployeeHistory(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const employeeId = oid(req.params.employeeId);
  const employee = await HrEmployee.findOne({ _id: employeeId, ...s(tenantId, workspaceId) }).lean();
  if (!employee) throw ApiError.notFound("Employee not found");

  const [auditEvents, archives] = await Promise.all([
    HrAuditEvent.find({
      ...s(tenantId, workspaceId),
      entityKind: "HrEmployee",
      entityId: String(employeeId),
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    HrEmployeeArchive.find({ employeeId, ...s(tenantId, workspaceId) })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  return {
    employee: formatLeanDoc(employee),
    auditEvents: auditEvents.map(formatLeanDoc),
    archives: archives.map(formatLeanDoc),
  };
}

export async function deleteEmployee(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const employeeId = oid(req.params.employeeId);
  const doc = await HrEmployee.findOne({ _id: employeeId, ...s(tenantId, workspaceId) });
  if (!doc) throw ApiError.notFound("Employee not found");
  if (doc.archived) throw ApiError.badRequest("Employee is already archived");

  const before = formatLeanDoc(doc);

  await HrTask.updateMany(
    {
      ...s(tenantId, workspaceId),
      assignedTo: doc.userId,
      status: { $nin: ["done", "cancelled"] },
    },
    { $set: { status: "cancelled" } },
  );

  await HrEmployeeArchive.create({
    tenantId,
    workspaceId,
    employeeId: doc._id,
    userId: doc.userId,
    snapshot: before,
    archivedBy: actorId(req),
    reason: String(req.body?.reason ?? "").slice(0, 500),
  });

  doc.archived = true;
  doc.archivedAt = new Date();
  doc.archivedBy = actorId(req);
  doc.status = "terminated";
  await doc.save();

  if (doc.userId) {
    await notifyUsers(
      {
        tenantId,
        workspaceId,
        type: "employee",
        title: "Employment record archived",
        body: "Your HR employee profile has been archived by HR.",
        linkKind: "profile",
        linkId: String(doc._id),
      },
      [String(doc.userId)],
    );
  }

  await recordAuditEvent(req, {
    action: "employee.archive",
    entityKind: "HrEmployee",
    entityId: employeeId,
    before,
    after: formatLeanDoc(doc),
  });
  return { ok: true, employee: formatLeanDoc(doc) };
}

export async function getMyEmployeeProfile(req) {
  const row = await ensureEmployeeForUser(req);
  return formatLeanDoc(row);
}

export async function updateMyEmployeeProfile(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const ensured = await ensureEmployeeForUser(req);
  const doc = await HrEmployee.findById(ensured._id ?? ensured.id);
  if (!doc) throw ApiError.notFound("Employee profile not found");
  const before = formatLeanDoc(doc);
  const body = req.body ?? {};
  if (body.phone !== undefined) doc.phone = body.phone;
  if (body.address !== undefined) doc.address = body.address;
  if (body.photoUrl !== undefined) doc.photoUrl = body.photoUrl;
  if (body.emergencyContact) doc.emergencyContact = body.emergencyContact;
  await doc.save();
  await recordAuditEvent(req, {
    action: "profile.update",
    entityKind: "HrEmployee",
    entityId: String(doc._id),
    before,
    after: formatLeanDoc(doc),
  });
  return formatLeanDoc(doc);
}

// ——— Attendance ———

export async function listAttendance(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const isManager = isHrManagerRole(workspaceRole(req));
  const filter = { ...s(tenantId, workspaceId) };
  if (!isManager) filter.userId = actorId(req);
  if (req.query.userId && isManager) filter.userId = oid(req.query.userId);
  if (req.query.from) filter.date = { ...filter.date, $gte: new Date(req.query.from) };
  if (req.query.to) filter.date = { ...filter.date, $lte: new Date(req.query.to) };
  const rows = await HrAttendance.find(filter).sort({ date: -1 }).limit(200).lean();
  return rows.map(formatLeanDoc);
}

export async function clockIn(req) {
  const employee = await ensureEmployeeForUser(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const today = startOfDay();
  let row = await HrAttendance.findOne({
    ...s(tenantId, workspaceId),
    userId: actorId(req),
    date: { $gte: today, $lte: endOfDay() },
  });
  if (row?.clockIn) throw ApiError.badRequest("Already clocked in today");
  const now = new Date();
  if (!row) {
    row = await HrAttendance.create({
      tenantId,
      workspaceId,
      employeeId: employee._id,
      userId: actorId(req),
      date: today,
      clockIn: now,
      status: "present",
    });
  } else {
    row.clockIn = now;
    row.status = "present";
    await row.save();
  }
  await recordAuditEvent(req, {
    action: "attendance.clock_in",
    entityKind: "HrAttendance",
    entityId: String(row._id),
    before: null,
    after: formatLeanDoc(row),
    meta: { date: today.toISOString() },
  });
  return formatLeanDoc(row);
}

export async function clockOut(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const today = startOfDay();
  const row = await HrAttendance.findOne({
    ...s(tenantId, workspaceId),
    userId: actorId(req),
    date: { $gte: today, $lte: endOfDay() },
  });
  if (!row?.clockIn) throw ApiError.badRequest("Clock in first");
  if (row.clockOut) throw ApiError.badRequest("Already clocked out");
  const before = formatLeanDoc(row);
  row.clockOut = new Date();
  const ms = row.clockOut - row.clockIn;
  const workMinutes = Math.floor(ms / 60000);
  if (workMinutes > 8 * 60) row.overtimeMinutes = workMinutes - 8 * 60;
  await row.save();
  await recordAuditEvent(req, {
    action: "attendance.clock_out",
    entityKind: "HrAttendance",
    entityId: String(row._id),
    before,
    after: formatLeanDoc(row),
    meta: { date: today.toISOString() },
  });
  return formatLeanDoc(row);
}

// ——— Leave ———

export async function listLeaves(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const isManager = isHrManagerRole(workspaceRole(req));
  const filter = { ...s(tenantId, workspaceId) };
  if (!isManager) filter.userId = actorId(req);
  if (req.query.status) filter.status = req.query.status;
  const rows = await HrLeaveRequest.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  return rows.map(formatLeanDoc);
}

export async function requestLeave(req) {
  const employee = await ensureEmployeeForUser(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const doc = await HrLeaveRequest.create({
    tenantId,
    workspaceId,
    employeeId: employee._id,
    userId: actorId(req),
    leaveType: body.leaveType ?? "paid_leave",
    startDate: new Date(body.startDate),
    endDate: new Date(body.endDate),
    reason: body.reason ?? "",
    status: "pending",
  });

  await notifyWorkspaceRoles(
    {
      tenantId,
      workspaceId,
      type: "leave_request",
      title: "New leave request",
      body: `${employee.fullName} requested leave`,
      linkKind: "leave",
      linkId: doc.id,
    },
    ["owner", "admin", "manager"],
  );

  await recordAuditEvent(req, {
    action: "leave.request",
    entityKind: "HrLeaveRequest",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
  });

  return formatLeanDoc(doc);
}

export async function approveLeave(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const leaveId = oid(req.params.leaveId);
  const doc = await HrLeaveRequest.findOne({ _id: leaveId, ...s(tenantId, workspaceId) });
  if (!doc) throw ApiError.notFound("Leave request not found");
  const before = formatLeanDoc(doc);
  doc.status = "approved";
  doc.hrComment = req.body?.hrComment ?? doc.hrComment;
  doc.reviewedBy = actorId(req);
  doc.reviewedAt = new Date();
  await doc.save();

  const cur = new Date(doc.startDate);
  const end = new Date(doc.endDate);
  while (cur <= end) {
    const day = startOfDay(cur);
    await HrAttendance.findOneAndUpdate(
      { ...s(tenantId, workspaceId), userId: doc.userId, date: { $gte: day, $lte: endOfDay(day) } },
      {
        $set: {
          tenantId,
          workspaceId,
          employeeId: doc.employeeId,
          userId: doc.userId,
          date: day,
          status: "on_leave",
        },
      },
      { upsert: true },
    );
    cur.setDate(cur.getDate() + 1);
  }

  await createHrNotification({
    tenantId,
    workspaceId,
    userId: doc.userId,
    type: "leave_approved",
    title: "Leave approved",
    body: doc.hrComment || "Your leave request was approved.",
    linkKind: "leave",
    linkId: doc.id,
  });

  await recordAuditEvent(req, {
    action: "leave.approve",
    entityKind: "HrLeaveRequest",
    entityId: leaveId,
    before,
    after: formatLeanDoc(doc),
  });

  return formatLeanDoc(doc);
}

export async function rejectLeave(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const leaveId = oid(req.params.leaveId);
  const doc = await HrLeaveRequest.findOne({ _id: leaveId, ...s(tenantId, workspaceId) });
  if (!doc) throw ApiError.notFound("Leave request not found");
  const before = formatLeanDoc(doc);
  doc.status = "rejected";
  doc.hrComment = req.body?.hrComment ?? "";
  doc.reviewedBy = actorId(req);
  doc.reviewedAt = new Date();
  await doc.save();

  await createHrNotification({
    tenantId,
    workspaceId,
    userId: doc.userId,
    type: "leave_rejected",
    title: "Leave rejected",
    body: doc.hrComment || "Your leave request was rejected.",
    linkKind: "leave",
    linkId: doc.id,
  });

  await recordAuditEvent(req, {
    action: "leave.reject",
    entityKind: "HrLeaveRequest",
    entityId: leaveId,
    before,
    after: formatLeanDoc(doc),
  });

  return formatLeanDoc(doc);
}

export async function cancelLeave(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const leaveId = oid(req.params.leaveId);
  const doc = await HrLeaveRequest.findOne({
    _id: leaveId,
    ...s(tenantId, workspaceId),
    userId: actorId(req),
    status: "pending",
  });
  if (!doc) throw ApiError.notFound("Pending leave request not found");
  const before = formatLeanDoc(doc);
  doc.status = "cancelled";
  await doc.save();
  await recordAuditEvent(req, {
    action: "leave.cancel",
    entityKind: "HrLeaveRequest",
    entityId: leaveId,
    before,
    after: formatLeanDoc(doc),
  });
  return formatLeanDoc(doc);
}

// ——— Payroll ———

export async function listPayroll(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const isManager = isHrManagerRole(workspaceRole(req));
  if (isManager) {
    const rows = await HrPayroll.find({ ...s(tenantId, workspaceId) }).sort({ period: -1 }).lean();
    return rows.map(formatLeanDoc);
  }
  const rows = await HrPayroll.find({
    ...s(tenantId, workspaceId),
    "lines.userId": actorId(req),
  })
    .sort({ period: -1 })
    .lean();
  return rows.map((p) => {
    const formatted = formatLeanDoc(p);
    formatted.lines = (p.lines ?? [])
      .filter((l) => String(l.userId) === String(actorId(req)))
      .map(formatLeanDoc);
    return formatted;
  });
}

export async function generatePayroll(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const period = resolvePayrollPeriod(req.body ?? {});
  const previous = await HrPayroll.findOne({ ...s(tenantId, workspaceId), period }).lean();
  const employees = await HrEmployee.find({
    ...s(tenantId, workspaceId),
    status: "active",
    archived: { $ne: true },
  }).lean();
  const lines = employees.map((e) => {
    const bonus = e.monthlyBonus ?? 0;
    const deductions = e.monthlyDeductions ?? 0;
    const overtime = Number(e.monthlyOvertime) || 0;
    const base = e.baseSalary ?? 0;
    const taxes = Math.round((base + bonus + overtime) * 0.1);
    const netPay = payrollLineNet(base, bonus, overtime, deductions, taxes);
    return {
      employeeId: e._id,
      userId: e.userId,
      employeeName: e.fullName,
      baseSalary: base,
      bonus,
      deductions,
      overtime,
      taxes,
      netPay,
      status: "pending",
    };
  });
  const totalAmount = lines.reduce((sum, l) => sum + l.netPay, 0);
  const doc = await HrPayroll.findOneAndUpdate(
    { ...s(tenantId, workspaceId), period },
    {
      $set: {
        tenantId,
        workspaceId,
        period,
        status: "generated",
        lines,
        totalAmount,
        generatedBy: actorId(req),
        generatedAt: new Date(),
        paidAt: undefined,
      },
    },
    { upsert: true, new: true },
  );

  await notifyUsers(
    {
      tenantId,
      workspaceId,
      type: "payroll",
      title: "Payroll generated",
      body: `Payslip available for ${period}`,
      linkKind: "payroll",
      linkId: doc.id,
    },
    lines.map((l) => String(l.userId)),
  );

  await recordAuditEvent(req, {
    action: "payroll.generate",
    entityKind: "HrPayroll",
    entityId: doc.id,
    before: previous ? formatLeanDoc(previous) : null,
    after: formatLeanDoc(doc),
    meta: { period },
  });

  return formatLeanDoc(doc);
}

export async function markPayrollPaid(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const payrollId = oid(req.params.payrollId);
  const body = req.body ?? {};
  const doc = await HrPayroll.findOne({ _id: payrollId, ...s(tenantId, workspaceId) });
  if (!doc) throw ApiError.notFound("Payroll not found");

  const lineId = body.lineId;
  const employeeId = body.employeeId;
  if (!lineId && !employeeId) {
    throw ApiError.badRequest("lineId or employeeId is required to mark a single employee as paid");
  }

  const line = lineId
    ? doc.lines.id(lineId)
    : doc.lines.find(
        (l) =>
          String(l.employeeId) === String(employeeId) || String(l._id) === String(employeeId),
      );
  if (!line) throw ApiError.notFound("Payroll line not found");
  if (line.status === "paid") throw ApiError.badRequest("This employee payroll is already marked paid");

  const before = formatLeanDoc(doc);
  line.status = "paid";
  line.paidAt = new Date();

  const allPaid = doc.lines.length > 0 && doc.lines.every((l) => l.status === "paid");
  doc.status = allPaid ? "paid" : "generated";
  doc.paidAt = allPaid ? new Date() : undefined;
  await doc.save();

  if (line.userId) {
    await notifyUsers(
      {
        tenantId,
        workspaceId,
        type: "payroll",
        title: "Salary paid",
        body: `Your salary for ${doc.period} has been marked as paid.`,
        linkKind: "payroll",
        linkId: String(doc._id),
      },
      [String(line.userId)],
    );
  }

  await recordAuditEvent(req, {
    action: "payroll.line_mark_paid",
    entityKind: "HrPayroll",
    entityId: payrollId,
    before,
    after: formatLeanDoc(doc),
    meta: { lineId: String(line._id), employeeId: String(line.employeeId) },
  });
  return formatLeanDoc(doc);
}

// ——— Documents ———

function ensureHrUploadDir(workspaceId) {
  const dir = path.join(HR_UPLOAD_ROOT, String(workspaceId));
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function listDocuments(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const isManager = isHrManagerRole(workspaceRole(req));
  const filter = { ...s(tenantId, workspaceId), archived: false };
  if (!isManager) filter.userId = actorId(req);
  if (req.query.employeeId && isManager) filter.employeeId = oid(req.query.employeeId);
  const rows = await HrDocument.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  return rows.map(formatLeanDoc);
}

async function resolveDocumentRecipients(req, body) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const destinationType = body.destinationType ?? "employee";
  const isManager = isHrManagerRole(workspaceRole(req));

  if (!isManager && destinationType !== "employee") {
    throw ApiError.forbidden("Only HR managers can send documents to groups");
  }

  if (destinationType === "employee") {
    let userId = body.userId ? oid(body.userId) : actorId(req);
    if (!isManager && String(userId) !== String(actorId(req))) {
      throw ApiError.forbidden("Cannot upload documents for other users");
    }
    const emp = await HrEmployee.findOne({ ...s(tenantId, workspaceId), userId }).lean();
    return [{ userId, employeeId: emp?._id, destinationType }];
  }

  if (destinationType === "employees") {
    const raw = body.userIds ?? body["userIds[]"];
    const userIds = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(oid);
    if (userIds.length === 0) throw ApiError.badRequest("Select at least one employee");
    const emps = await HrEmployee.find({
      ...s(tenantId, workspaceId),
      userId: { $in: userIds },
      archived: { $ne: true },
    }).lean();
    return emps.map((e) => ({
      userId: e.userId,
      employeeId: e._id,
      destinationType,
    }));
  }

  if (destinationType === "department") {
    const departmentId = body.departmentId ? oid(body.departmentId) : null;
    if (!departmentId) throw ApiError.badRequest("Department is required");
    const emps = await HrEmployee.find({
      ...s(tenantId, workspaceId),
      departmentId,
      archived: { $ne: true },
    }).lean();
    if (emps.length === 0) throw ApiError.badRequest("No active employees in this department");
    return emps.map((e) => ({
      userId: e.userId,
      employeeId: e._id,
      destinationType,
      destinationDepartmentId: departmentId,
    }));
  }

  if (destinationType === "company") {
    const emps = await HrEmployee.find({
      ...s(tenantId, workspaceId),
      archived: { $ne: true },
    }).lean();
    if (emps.length === 0) throw ApiError.badRequest("No employees to deliver documents to");
    return emps.map((e) => ({
      userId: e.userId,
      employeeId: e._id,
      destinationType,
    }));
  }

  throw ApiError.badRequest("Invalid document destination");
}

export async function uploadDocument(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  if (!req.file) throw ApiError.badRequest("File required");
  const body = req.body ?? {};
  const recipients = await resolveDocumentRecipients(req, body);
  const dir = ensureHrUploadDir(workspaceId);
  const destName = `${Date.now()}-${req.file.filename}`;
  const destPath = path.join(dir, destName);
  fs.renameSync(req.file.path, destPath);
  const fileUrl = `/uploads/hr/${workspaceId}/${destName}`;

  const created = [];
  for (const recipient of recipients) {
    const doc = await HrDocument.create({
      tenantId,
      workspaceId,
      employeeId: recipient.employeeId,
      userId: recipient.userId,
      title: body.title ?? req.file.originalname,
      docType: body.docType ?? "other",
      destinationType: recipient.destinationType ?? body.destinationType ?? "employee",
      destinationDepartmentId: recipient.destinationDepartmentId,
      recipientUserIds: recipients.map((r) => r.userId),
      fileUrl,
      uploadedBy: actorId(req),
    });
    created.push(formatLeanDoc(doc));
  }

  await notifyUsers(
    {
      tenantId,
      workspaceId,
      type: "document",
      title: "New HR document",
      body: body.title ?? req.file.originalname,
      linkKind: "document",
      linkId: created[0]?.id,
    },
    recipients.map((r) => String(r.userId)),
  );

  await recordAuditEvent(req, {
    action: "document.upload",
    entityKind: "HrDocument",
    entityId: created[0]?.id,
    before: null,
    after: created[0] ?? null,
    meta: { fileUrl, recipientCount: created.length },
  });

  return created.length === 1 ? created[0] : { documents: created, count: created.length };
}

export async function archiveDocument(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const doc = await HrDocument.findOne({
    _id: oid(req.params.documentId),
    ...s(tenantId, workspaceId),
  });
  if (!doc) throw ApiError.notFound("Document not found");
  const before = formatLeanDoc(doc);
  doc.archived = true;
  await doc.save();
  await recordAuditEvent(req, {
    action: "document.archive",
    entityKind: "HrDocument",
    entityId: String(doc._id),
    before,
    after: formatLeanDoc(doc),
  });
  return formatLeanDoc(doc);
}

// ——— Recruitment ———

export async function listRecruitments(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const rows = await HrRecruitment.find({ ...s(tenantId, workspaceId) }).sort({ createdAt: -1 }).lean();
  return rows.map((r) => ({
    ...formatLeanDoc(r),
    publicApplicationUrl: publicJobUrl(String(r._id)),
  }));
}

export async function createRecruitment(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const doc = await HrRecruitment.create({
    tenantId,
    workspaceId,
    title: body.title,
    departmentId: body.departmentId ? oid(body.departmentId) : undefined,
    description: body.description ?? "",
    location: body.location ?? "",
    employmentType: body.employmentType ?? "full_time",
    salaryRange: body.salaryRange ?? "",
    status: body.status ?? "open",
    createdBy: actorId(req),
  });
  await recordAuditEvent(req, {
    action: "recruitment.create",
    entityKind: "HrRecruitment",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
  });
  return {
    ...formatLeanDoc(doc),
    publicApplicationUrl: publicJobUrl(doc.id),
  };
}

export async function updateRecruitment(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const doc = await HrRecruitment.findOne({
    _id: oid(req.params.recruitmentId),
    ...s(tenantId, workspaceId),
  });
  if (!doc) throw ApiError.notFound("Job offer not found");
  const before = formatLeanDoc(doc);
  const body = req.body ?? {};
  if (body.title !== undefined) doc.title = body.title;
  if (body.description !== undefined) doc.description = body.description;
  if (body.location !== undefined) doc.location = body.location;
  if (body.employmentType !== undefined) doc.employmentType = body.employmentType;
  if (body.salaryRange !== undefined) doc.salaryRange = body.salaryRange;
  if (body.departmentId !== undefined) {
    doc.departmentId = body.departmentId ? oid(body.departmentId) : undefined;
  }
  if (body.status !== undefined) doc.status = body.status;
  await doc.save();
  await recordAuditEvent(req, {
    action: "recruitment.update",
    entityKind: "HrRecruitment",
    entityId: String(doc._id),
    before,
    after: formatLeanDoc(doc),
  });
  return {
    ...formatLeanDoc(doc),
    publicApplicationUrl: publicJobUrl(doc.id),
  };
}

export async function deleteRecruitment(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const doc = await HrRecruitment.findOne({
    _id: oid(req.params.recruitmentId),
    ...s(tenantId, workspaceId),
  });
  if (!doc) throw ApiError.notFound("Job offer not found");
  const before = formatLeanDoc(doc);
  doc.status = "closed";
  await doc.save();
  await recordAuditEvent(req, {
    action: "recruitment.close",
    entityKind: "HrRecruitment",
    entityId: String(doc._id),
    before,
    after: formatLeanDoc(doc),
  });
  return { ok: true, recruitment: formatLeanDoc(doc) };
}

export async function listCandidates(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const filter = { ...s(tenantId, workspaceId) };
  if (req.query.recruitmentId) filter.recruitmentId = oid(req.query.recruitmentId);
  const rows = await HrCandidate.find(filter).sort({ createdAt: -1 }).lean();
  return rows.map(formatLeanDoc);
}

export async function createCandidate(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const doc = await HrCandidate.create({
    tenantId,
    workspaceId,
    recruitmentId: oid(body.recruitmentId),
    fullName: body.fullName,
    email: body.email ?? "",
    phone: body.phone ?? "",
    stage: body.stage ?? "applied",
    notes: body.notes ?? "",
    interviewAt: body.interviewAt ? new Date(body.interviewAt) : undefined,
  });
  await recordAuditEvent(req, {
    action: "candidate.create",
    entityKind: "HrCandidate",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
  });
  return formatLeanDoc(doc);
}

export async function updateCandidate(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const doc = await HrCandidate.findOne({
    _id: oid(req.params.candidateId),
    ...s(tenantId, workspaceId),
  });
  if (!doc) throw ApiError.notFound("Candidate not found");
  const before = formatLeanDoc(doc);
  const body = req.body ?? {};
  if (body.stage) doc.stage = body.stage;
  if (body.notes !== undefined) doc.notes = body.notes;
  if (body.interviewNotes !== undefined) doc.notes = body.interviewNotes;
  const hadInterview = Boolean(doc.interviewAt);
  if (body.interviewAt) doc.interviewAt = new Date(body.interviewAt);
  await doc.save();

  if (body.interviewAt && !hadInterview) {
    await notifyUsers(
      {
        tenantId,
        workspaceId,
        type: "recruitment",
        title: "Interview scheduled",
        body: `Interview scheduled for ${doc.fullName}`,
        linkKind: "recruitment",
        linkId: String(doc.recruitmentId),
      },
      [String(actorId(req))],
    );
  }
  await recordAuditEvent(req, {
    action: "candidate.update",
    entityKind: "HrCandidate",
    entityId: String(doc._id),
    before,
    after: formatLeanDoc(doc),
  });
  return formatLeanDoc(doc);
}

// ——— Requests ———

export async function listHrRequests(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const isManager = isHrManagerRole(workspaceRole(req));
  const filter = { ...s(tenantId, workspaceId) };
  if (!isManager) filter.userId = actorId(req);
  if (req.query.status) filter.status = req.query.status;
  const rows = await HrRequest.find(filter).sort({ createdAt: -1 }).limit(500).lean();
  const userIds = [...new Set(rows.map((r) => String(r.userId)))];
  const employees = await HrEmployee.find({
    ...s(tenantId, workspaceId),
    userId: { $in: userIds.map((id) => oid(id)) },
  })
    .select("userId fullName")
    .lean();
  const nameByUser = new Map(employees.map((e) => [String(e.userId), e.fullName]));
  const missingUserIds = userIds.filter((id) => !nameByUser.has(id));
  if (missingUserIds.length > 0) {
    const users = await User.find({ _id: { $in: missingUserIds.map((id) => oid(id)) } })
      .select("name")
      .lean();
    for (const u of users) nameByUser.set(String(u._id), u.name ?? "Member");
  }
  return rows.map((r) => ({
    ...formatLeanDoc(r),
    employeeName: nameByUser.get(String(r.userId)) ?? "Employee",
  }));
}

export async function createHrRequest(req) {
  const employee = await ensureEmployeeForUser(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const doc = await HrRequest.create({
    tenantId,
    workspaceId,
    userId: actorId(req),
    employeeId: employee?._id,
    requestType: body.requestType ?? "other",
    title: body.title,
    description: body.description ?? "",
    priority: body.priority ?? "medium",
    metadata: body.metadata ?? {},
  });

  await notifyWorkspaceRoles(
    {
      tenantId,
      workspaceId,
      type: "hr_request",
      title: "New HR request",
      body: body.title,
      linkKind: "request",
      linkId: doc.id,
    },
    ["owner", "admin", "manager"],
  );

  await recordAuditEvent(req, {
    action: "request.create",
    entityKind: "HrRequest",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
  });

  return formatLeanDoc(doc);
}

export async function reviewHrRequest(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const doc = await HrRequest.findOne({
    _id: oid(req.params.requestId),
    ...s(tenantId, workspaceId),
  });
  if (!doc) throw ApiError.notFound("Request not found");
  const before = formatLeanDoc(doc);
  const body = req.body ?? {};
  if (body.status) doc.status = body.status;
  if (body.hrResponse !== undefined) doc.hrResponse = body.hrResponse;
  if (body.priority) doc.priority = body.priority;
  doc.reviewedBy = actorId(req);
  doc.reviewedAt = new Date();
  await doc.save();

  await createHrNotification({
    tenantId,
    workspaceId,
    userId: doc.userId,
    type: "request_update",
    title: "HR request updated",
    body: doc.hrResponse || `Status: ${doc.status}`,
    linkKind: "request",
    linkId: doc.id,
  });

  await recordAuditEvent(req, {
    action: "request.review",
    entityKind: "HrRequest",
    entityId: String(doc._id),
    before,
    after: formatLeanDoc(doc),
  });

  return formatLeanDoc(doc);
}

// ——— Evaluations ———

export async function listEvaluations(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const isManager = isHrManagerRole(workspaceRole(req));
  const filter = { ...s(tenantId, workspaceId) };
  if (!isManager) filter.userId = actorId(req);
  if (req.query.employeeId && isManager) filter.employeeId = oid(req.query.employeeId);
  const rows = await HrEvaluation.find(filter).sort({ evaluatedAt: -1 }).lean();
  const empIds = [...new Set(rows.map((r) => String(r.employeeId)))];
  const employees =
    empIds.length > 0
      ? await HrEmployee.find({ _id: { $in: empIds.map((id) => oid(id)) }, ...s(tenantId, workspaceId) })
          .select("fullName")
          .lean()
      : [];
  const nameById = new Map(employees.map((e) => [String(e._id), e.fullName]));
  return rows.map((r) => ({
    ...formatLeanDoc(r),
    employeeName: nameById.get(String(r.employeeId)) ?? "",
  }));
}

export async function createEvaluation(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const employeeId = oid(body.employeeId);
  const emp = await HrEmployee.findOne({ _id: employeeId, ...s(tenantId, workspaceId) }).lean();
  if (!emp) throw ApiError.notFound("Employee not found");
  const criteria = body.criteria ?? {};
  const scores = Object.values(criteria).filter((n) => typeof n === "number");
  const overallScore =
    body.overallScore ??
    (scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 20) : undefined);
  const doc = await HrEvaluation.create({
    tenantId,
    workspaceId,
    employeeId,
    userId: emp.userId,
    period: body.period ?? periodKey(),
    criteria,
    overallScore,
    comments: body.comments ?? "",
    goals: body.goals ?? "",
    evaluatedBy: actorId(req),
  });
  if (overallScore != null) {
    await HrEmployee.updateOne({ _id: employeeId }, { $set: { performanceScore: overallScore } });
  }
  await createHrNotification({
    tenantId,
    workspaceId,
    userId: emp.userId,
    type: "evaluation",
    title: "Performance evaluation",
    body: `New evaluation for ${body.period ?? "current period"}`,
    linkKind: "evaluation",
    linkId: doc.id,
  });
  await recordAuditEvent(req, {
    action: "evaluation.create",
    entityKind: "HrEvaluation",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
    meta: { employeeId: String(employeeId), overallScore },
  });
  return formatLeanDoc(doc);
}

// ——— Tasks ———

export async function listTasks(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const isManager = isHrManagerRole(workspaceRole(req));
  const filter = { ...s(tenantId, workspaceId) };
  if (!isManager) filter.assignedTo = actorId(req);
  if (req.query.assignedTo && isManager) filter.assignedTo = oid(req.query.assignedTo);
  const rows = await HrTask.find(filter).sort({ dueDate: 1, createdAt: -1 }).lean();
  return rows.map(formatLeanDoc);
}

export async function createTask(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const assignedTo = oid(body.assignedTo);
  const emp = await HrEmployee.findOne({ ...s(tenantId, workspaceId), userId: assignedTo }).lean();
  const doc = await HrTask.create({
    tenantId,
    workspaceId,
    assignedTo,
    employeeId: emp?._id,
    title: body.title,
    description: body.description ?? "",
    taskType: body.taskType ?? "other",
    dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
    createdBy: actorId(req),
  });
  await createHrNotification({
    tenantId,
    workspaceId,
    userId: assignedTo,
    type: "task",
    title: "New HR task",
    body: body.title,
    linkKind: "task",
    linkId: doc.id,
  });
  await recordAuditEvent(req, {
    action: "task.create",
    entityKind: "HrTask",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
    meta: { assignedTo: String(assignedTo) },
  });
  return formatLeanDoc(doc);
}

export async function updateTask(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const isManager = isHrManagerRole(workspaceRole(req));
  const filter = { _id: oid(req.params.taskId), ...s(tenantId, workspaceId) };
  if (!isManager) filter.assignedTo = actorId(req);
  const doc = await HrTask.findOne(filter);
  if (!doc) throw ApiError.notFound("Task not found");
  const before = formatLeanDoc(doc);
  const body = req.body ?? {};
  if (body.status) doc.status = body.status;
  if (isManager && body.title) doc.title = body.title;
  await doc.save();
  await recordAuditEvent(req, {
    action: "task.update",
    entityKind: "HrTask",
    entityId: String(doc._id),
    before,
    after: formatLeanDoc(doc),
  });
  return formatLeanDoc(doc);
}

// ——— Announcements & meetings ———

export async function listAnnouncements(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const rows = await HrAnnouncement.find({ ...s(tenantId, workspaceId) })
    .sort({ pinned: -1, publishedAt: -1 })
    .limit(100)
    .lean();
  return rows.map(formatLeanDoc);
}

export async function createAnnouncement(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const doc = await HrAnnouncement.create({
    tenantId,
    workspaceId,
    title: body.title,
    body: body.body ?? "",
    category: body.category ?? "general",
    pinned: !!body.pinned,
    authorId: actorId(req),
  });
  const accesses = await UserWorkspaceAccess.find({ tenantId, workspaceId }).select("userId").lean();
  await notifyUsers(
    {
      tenantId,
      workspaceId,
      type: "announcement",
      title: body.title,
      body: (body.body ?? "").slice(0, 200),
      linkKind: "announcement",
      linkId: doc.id,
    },
    accesses.map((a) => String(a.userId)),
  );
  await recordAuditEvent(req, {
    action: "announcement.create",
    entityKind: "HrAnnouncement",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
  });
  return formatLeanDoc(doc);
}

export async function listMeetings(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const isManager = isHrManagerRole(workspaceRole(req));
  const filter = { ...s(tenantId, workspaceId) };
  if (!isManager) filter.attendeeUserIds = { $in: [actorId(req)] };
  const rows = await HrMeeting.find(filter).sort({ scheduledAt: -1 }).limit(100).lean();
  return enrichMeetings(rows);
}

export async function getMeeting(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const meetingId = oid(req.params.meetingId);
  const isManager = isHrManagerRole(workspaceRole(req));
  const filter = { ...s(tenantId, workspaceId), _id: meetingId };
  if (!isManager) filter.attendeeUserIds = { $in: [actorId(req)] };
  const row = await HrMeeting.findOne(filter).lean();
  if (!row) throw ApiError.notFound("Meeting not found");
  const [enriched] = await enrichMeetings([row]);
  return enriched;
}

export async function createMeeting(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const attendeeUserIds = (body.attendeeUserIds ?? []).map(oid);
  if (attendeeUserIds.length > 0) {
    const memberCount = await UserWorkspaceAccess.countDocuments({
      tenantId,
      workspaceId,
      userId: { $in: attendeeUserIds },
    });
    if (memberCount !== attendeeUserIds.length) {
      throw ApiError.badRequest("Some selected people are not members of this workspace");
    }
  }
  const meetingType = body.meetingType === "online" ? "online" : "physical";
  const description = String(body.description ?? body.comment ?? "").trim();
  if (meetingType === "online" && !extractFirstUrl(description)) {
    throw ApiError.badRequest("Online meetings must include a meeting link in the description");
  }

  const doc = await HrMeeting.create({
    tenantId,
    workspaceId,
    title: body.title,
    description,
    scheduledAt: new Date(body.scheduledAt),
    durationMinutes: body.durationMinutes ?? 60,
    location: body.location ?? "",
    meetingType,
    meetingLink: "",
    attendeeUserIds,
    createdBy: actorId(req),
  });
  const meetingBody =
    meetingType === "online"
      ? `${body.title} — Tap to view details and use the link in the description.`
      : `${body.title} — Tap to view location and details.`;

  await notifyUsers(
    {
      tenantId,
      workspaceId,
      type: "meeting",
      title: "Meeting scheduled",
      body: meetingBody,
      linkKind: "meeting",
      linkId: doc.id,
    },
    attendeeUserIds.map(String),
  );
  await recordAuditEvent(req, {
    action: "meeting.create",
    entityKind: "HrMeeting",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
    meta: { attendeeUserIds: attendeeUserIds.map(String) },
  });
  return formatLeanDoc(doc);
}

// ——— Departments ———

export async function listDepartments(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const rows = await HrDepartment.find({ ...s(tenantId, workspaceId) }).sort({ name: 1 }).lean();
  return rows.map(formatLeanDoc);
}

export async function createDepartment(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const body = req.body ?? {};
  const doc = await HrDepartment.create({
    tenantId,
    workspaceId,
    name: body.name,
    description: body.description ?? "",
  });
  await recordAuditEvent(req, {
    action: "department.create",
    entityKind: "HrDepartment",
    entityId: doc.id,
    before: null,
    after: formatLeanDoc(doc),
  });
  return formatLeanDoc(doc);
}

// ——— Notifications ———

export async function listNotifications(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const rows = await HrNotification.find({ ...s(tenantId, workspaceId), userId: actorId(req) })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  return rows.map(formatLeanDoc);
}

export async function markNotificationsRead(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const ids = (req.body?.ids ?? []).map(oid);
  const filter = { ...s(tenantId, workspaceId), userId: actorId(req), readAt: null };
  if (ids.length) filter._id = { $in: ids };
  await HrNotification.updateMany(filter, { $set: { readAt: new Date() } });
  await recordAuditEvent(req, {
    action: "notification.mark_read",
    entityKind: "HrNotification",
    entityId: "",
    before: null,
    after: null,
    meta: { ids: ids.map(String), all: ids.length === 0 },
  });
  return { ok: true };
}

export async function getNotificationDetail(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const notificationId = oid(req.params.notificationId);
  const row = await HrNotification.findOne({
    _id: notificationId,
    ...s(tenantId, workspaceId),
    userId: actorId(req),
  }).lean();
  if (!row) throw ApiError.notFound("Notification not found");
  const notification = formatLeanDoc(row);
  const detail = await resolveNotificationDetail(
    notification,
    { tenantId, workspaceId },
    actorId(req),
    isHrManagerRole(workspaceRole(req)),
  );
  return { notification, detail };
}

export async function getAnalytics(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  return buildHrAnalytics(tenantId, workspaceId);
}

// ——— Audit trail ———

export async function listAuditEvents(req) {
  assertHrManager(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const filter = { ...s(tenantId, workspaceId) };
  if (req.query.entityKind) filter.entityKind = String(req.query.entityKind);
  if (req.query.entityId) filter.entityId = String(req.query.entityId);
  if (req.query.actorUserId) filter.actorUserId = oid(req.query.actorUserId);
  if (req.query.action) filter.action = String(req.query.action);
  const rows = await HrAuditEvent.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  return rows.map(formatLeanDoc);
}
