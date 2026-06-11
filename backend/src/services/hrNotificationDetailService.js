import { HrEmployee } from "../models/HrEmployee.js";
import { HrLeaveRequest } from "../models/HrLeaveRequest.js";
import { HrPayroll } from "../models/HrPayroll.js";
import { HrDocument } from "../models/HrDocument.js";
import { HrRecruitment } from "../models/HrRecruitment.js";
import { HrRequest } from "../models/HrRequest.js";
import { HrEvaluation } from "../models/HrEvaluation.js";
import { HrTask } from "../models/HrTask.js";
import { HrAnnouncement } from "../models/HrAnnouncement.js";
import { HrMeeting } from "../models/HrMeeting.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { extractFirstUrl } from "../utils/extractUrl.js";
const DOC_TYPE_LABELS = {
  contract: "Contract",
  id_card: "ID card",
  salary_slip: "Payslip",
  salary_certificate: "Salary certificate",
  hr_notice: "HR notice",
  internal_policy: "Internal policy",
  certificate: "Certificate",
  warning: "Warning",
  performance_review: "Performance review",
  administrative: "Administrative",
  other: "Other",
};

const LEAVE_TYPE_LABELS = {
  paid_leave: "Paid leave",
  sick_leave: "Sick leave",
  vacation: "Vacation",
  maternity: "Maternity",
  emergency: "Emergency",
  remote_work: "Remote work",
};

function field(label, value) {
  if (value === undefined || value === null || value === "") return null;
  return { label, value: String(value) };
}

function fmtDate(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fmtDateOnly(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function buildDetail(kind, fields, actions = [], extraBody = "") {
  return {
    kind,
    fields: fields.filter(Boolean),
    actions,
    body: extraBody || undefined,
  };
}

async function enrichMeetingAttendees(rows) {
  const allUserIds = [
    ...new Set(rows.flatMap((r) => (r.attendeeUserIds ?? []).map((id) => String(id)))),
  ];
  const users =
    allUserIds.length > 0
      ? await User.find({ _id: { $in: allUserIds } })
          .select("name")
          .lean()
      : [];
  const nameById = new Map(users.map((u) => [String(u._id), u.name]));
  return rows.map((r) => ({
    ...r,
    attendeeNames: (r.attendeeUserIds ?? []).map((id) => nameById.get(String(id)) ?? "Member"),
  }));
}

export async function resolveNotificationDetail(
  notification,
  scopeFilter,
  actorId,
  isManager,
) {
  const { tenantId, workspaceId } = scopeFilter;
  const linkKind = notification.linkKind ?? "";
  const linkId = notification.linkId ?? "";

  if (!linkKind || !linkId) {
    return buildDetail("generic", [field("Type", notification.type)], [], notification.body ?? "");
  }

  const s = { tenantId, workspaceId };

  switch (linkKind) {
    case "profile": {
      const emp = await HrEmployee.findOne({ _id: linkId, ...s }).lean();
      if (!emp) throw ApiError.notFound("Employee profile not found");
      if (!isManager && String(emp.userId) !== String(actorId)) {
        throw ApiError.forbidden("Not allowed to view this profile");
      }
      return buildDetail("profile", [
        field("Full name", emp.fullName),
        field("Position", emp.position),
        field("Email", emp.email),
        field("Status", emp.status),
        field("Contract", emp.contractType),
        field("Hire date", fmtDateOnly(emp.hireDate)),
        field("Department ID", emp.departmentId ? String(emp.departmentId) : ""),
      ]);
    }

    case "leave": {
      const leave = await HrLeaveRequest.findOne({ _id: linkId, ...s }).lean();
      if (!leave) throw ApiError.notFound("Leave request not found");
      if (!isManager && String(leave.userId) !== String(actorId)) {
        throw ApiError.forbidden("Not allowed to view this leave request");
      }
      return buildDetail("leave", [
        field("Leave type", LEAVE_TYPE_LABELS[leave.leaveType] ?? leave.leaveType),
        field("Status", leave.status),
        field("From", fmtDateOnly(leave.startDate)),
        field("To", fmtDateOnly(leave.endDate)),
        field("Reason", leave.reason),
        field("HR comment", leave.hrComment),
        field("Reviewed at", fmtDate(leave.reviewedAt)),
      ]);
    }

    case "payroll": {
      const payroll = await HrPayroll.findOne({ _id: linkId, ...s }).lean();
      if (!payroll) throw ApiError.notFound("Payroll not found");
      const line = (payroll.lines ?? []).find((l) => String(l.userId) === String(actorId));
      if (!isManager && !line) throw ApiError.forbidden("Not allowed to view this payroll");
      const target = isManager && !line ? payroll.lines?.[0] : line;
      return buildDetail("payroll", [
        field("Period", payroll.period),
        field("Payroll status", payroll.status),
        field("Employee", target?.employeeName),
        field("Base salary", target?.baseSalary != null ? String(target.baseSalary) : ""),
        field("Bonus", target?.bonus != null ? String(target.bonus) : ""),
        field("Deductions", target?.deductions != null ? String(target.deductions) : ""),
        field("Net pay", target?.netPay != null ? String(target.netPay) : ""),
        field("Line status", target?.status),
        field("Paid at", fmtDate(target?.paidAt)),
        field("Generated at", fmtDate(payroll.generatedAt)),
      ]);
    }

    case "document": {
      const doc = await HrDocument.findOne({ _id: linkId, ...s, archived: false }).lean();
      if (!doc) throw ApiError.notFound("Document not found");
      if (!isManager && String(doc.userId) !== String(actorId)) {
        throw ApiError.forbidden("Not allowed to view this document");
      }
      const actions = doc.fileUrl
        ? [{ label: "Download file", href: doc.fileUrl, external: true }]
        : [];
      return buildDetail(
        "document",
        [
          field("Title", doc.title),
          field("Document type", DOC_TYPE_LABELS[doc.docType] ?? doc.docType),
          field("Shared on", fmtDate(doc.createdAt)),
          field("Distribution", doc.destinationType),
          field("Note", doc.content),
        ],
        actions,
      );
    }

    case "recruitment": {
      if (!isManager) throw ApiError.forbidden("Recruitment details are for HR managers");
      const job = await HrRecruitment.findOne({ _id: linkId, ...s }).lean();
      if (!job) throw ApiError.notFound("Job opening not found");
      return buildDetail("recruitment", [
        field("Position", job.title),
        field("Status", job.status),
        field("Location", job.location),
        field("Employment type", job.employmentType),
        field("Salary range", job.salaryRange),
        field("Description", job.description),
      ]);
    }

    case "request": {
      const hrReq = await HrRequest.findOne({ _id: linkId, ...s }).lean();
      if (!hrReq) throw ApiError.notFound("HR request not found");
      if (!isManager && String(hrReq.userId) !== String(actorId)) {
        throw ApiError.forbidden("Not allowed to view this request");
      }
      return buildDetail("request", [
        field("Title", hrReq.title),
        field("Type", hrReq.requestType?.replace(/_/g, " ")),
        field("Status", hrReq.status),
        field("Priority", hrReq.priority),
        field("Description", hrReq.description),
        field("HR response", hrReq.hrResponse),
        field("Submitted", fmtDate(hrReq.createdAt)),
        field("Reviewed at", fmtDate(hrReq.reviewedAt)),
      ]);
    }

    case "evaluation": {
      const evaluation = await HrEvaluation.findOne({ _id: linkId, ...s }).lean();
      if (!evaluation) throw ApiError.notFound("Evaluation not found");
      if (!isManager && String(evaluation.userId) !== String(actorId)) {
        throw ApiError.forbidden("Not allowed to view this evaluation");
      }
      const criteria = evaluation.criteria ?? {};
      const criteriaFields = Object.entries(criteria).map(([key, score]) =>
        field(key.replace(/_/g, " "), score),
      );
      return buildDetail("evaluation", [
        field("Period", evaluation.period),
        field("Overall score", evaluation.overallScore),
        field("Comments", evaluation.comments),
        field("Goals", evaluation.goals),
        field("Evaluated at", fmtDate(evaluation.evaluatedAt ?? evaluation.createdAt)),
        ...criteriaFields,
      ]);
    }

    case "task": {
      const task = await HrTask.findOne({ _id: linkId, ...s }).lean();
      if (!task) throw ApiError.notFound("Task not found");
      if (!isManager && String(task.assignedTo) !== String(actorId)) {
        throw ApiError.forbidden("Not allowed to view this task");
      }
      return buildDetail("task", [
        field("Title", task.title),
        field("Type", task.taskType?.replace(/_/g, " ")),
        field("Status", task.status?.replace(/_/g, " ")),
        field("Due date", fmtDate(task.dueDate)),
        field("Description", task.description),
      ]);
    }

    case "announcement": {
      const announcement = await HrAnnouncement.findOne({ _id: linkId, ...s }).lean();
      if (!announcement) throw ApiError.notFound("Announcement not found");
      return buildDetail(
        "announcement",
        [
          field("Title", announcement.title),
          field("Category", announcement.category),
          field("Published", fmtDate(announcement.publishedAt ?? announcement.createdAt)),
        ],
        [],
        announcement.body ?? "",
      );
    }

    case "meeting": {
      const filter = { _id: linkId, ...s };
      if (!isManager) filter.attendeeUserIds = { $in: [actorId] };
      const meeting = await HrMeeting.findOne(filter).lean();
      if (!meeting) throw ApiError.notFound("Meeting not found");
      const [enriched] = await enrichMeetingAttendees([meeting]);
      const joinUrl = extractFirstUrl(enriched.description);
      const actions =
        enriched.meetingType === "online" && joinUrl
          ? [{ label: "Join meeting", href: joinUrl, external: true }]
          : [];
      return buildDetail("meeting", [
        field("Title", enriched.title),
        field("When", fmtDate(enriched.scheduledAt)),
        field("Duration", enriched.durationMinutes ? `${enriched.durationMinutes} minutes` : ""),
        field("Type", enriched.meetingType === "online" ? "Online" : "In person"),
        field("Location", enriched.meetingType === "physical" ? enriched.location : ""),
        field("Meeting link", joinUrl),
        field("Attendees", (enriched.attendeeNames ?? []).join(", ")),
        field("Description", enriched.description),
        field("Status", enriched.status),
      ], actions);
    }

    default:
      return buildDetail(linkKind || "generic", [field("Type", notification.type)], [], notification.body ?? "");
  }
}
