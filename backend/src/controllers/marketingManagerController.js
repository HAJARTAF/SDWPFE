import { ApiError } from "../utils/ApiError.js";
import {
  getMarketingHub,
  getBudgetOverview,
  marketingCreateFullCampaign,
  marketingUpdateCampaign,
  setDepartmentBudgets,
  upsertMarketingStrategy,
  createMarketingCalendarEvent,
  createMarketingReport,
  createMarketingApproval,
  reviewMarketingApproval,
  createMarketingResource,
  reviewBudgetRequest,
  marketingUpdateCampaignBudget,
  getFinancialTracking,
  generateAutoReport,
  createMarketingPlan,
  updateMarketingPlan,
  duplicateMarketingPlan,
  archiveMarketingPlan,
  submitLaunchApprovalWorkflow,
  getMarketingContentCalendar,
  marketingCreateContentPost,
  marketingCreateCreativeRequest,
} from "../services/marketingManagerService.js";

function assertDesignTenant(req) {
  if (req.tenant?.sector !== "design") {
    throw ApiError.forbidden("Marketing operations require a Design & Communication tenant");
  }
}

function assertMarketingManager(req) {
  const role =
    req.effectiveAccess?.workspaceRole ??
    req.workspaceAccess?.workspaceRole ??
    "member";
  const allowed = new Set(["owner", "admin", "manager", "student"]);
  if (!allowed.has(role)) {
    throw ApiError.forbidden("Marketing Manager workspace role required");
  }
}

export async function getHub(req, res) {
  assertDesignTenant(req);
  const hub = await getMarketingHub(req.user.tenantId, req.workspace._id, req.user._id);
  return res.json(hub);
}

export async function getBudget(req, res) {
  assertDesignTenant(req);
  const budget = await getBudgetOverview(
    req.user.tenantId,
    req.workspace._id,
    req.query.campaignId
  );
  return res.json(budget);
}

export async function postCampaign(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  if (!req.body?.name?.trim()) throw ApiError.badRequest("name required");
  const campaign = await marketingCreateFullCampaign(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ campaign });
}

export async function patchCampaign(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const campaign = await marketingUpdateCampaign(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.id,
    req.body
  );
  if (!campaign) throw ApiError.notFound("Campaign not found");
  return res.json({ campaign });
}

export async function patchCampaignBudget(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const campaign = await marketingUpdateCampaignBudget(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.id,
    req.body
  );
  if (!campaign) throw ApiError.notFound("Campaign not found");
  return res.json({ campaign });
}

export async function putDepartmentBudgets(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const rows = await setDepartmentBudgets(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.id,
    req.body.allocations ?? req.body.departmentAllocations ?? []
  );
  if (!rows) throw ApiError.notFound("Campaign not found");
  return res.json({ allocations: rows });
}

export async function putStrategy(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const strategy = await upsertMarketingStrategy(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.campaignId,
    req.body
  );
  return res.json({ strategy });
}

export async function postCalendarEvent(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  if (!req.body?.title?.trim() || !req.body?.startAt) {
    throw ApiError.badRequest("title and startAt required");
  }
  const event = await createMarketingCalendarEvent(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ event });
}

export async function postReport(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  if (!req.body?.title?.trim()) throw ApiError.badRequest("title required");
  const report = await createMarketingReport(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ report });
}

export async function postApproval(req, res) {
  assertDesignTenant(req);
  if (!req.body?.title?.trim()) throw ApiError.badRequest("title required");
  const approval = await createMarketingApproval(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ approval });
}

export async function patchApproval(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const approval = await reviewMarketingApproval(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.id,
    req.body
  );
  if (!approval) throw ApiError.notFound("Approval not found");
  return res.json({ approval });
}

export async function postResource(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  if (!req.body?.name?.trim()) throw ApiError.badRequest("name required");
  const resource = await createMarketingResource(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ resource });
}

export async function getFinancial(req, res) {
  assertDesignTenant(req);
  const data = await getFinancialTracking(
    req.user.tenantId,
    req.workspace._id,
    req.query.campaignId
  );
  return res.json(data);
}

export async function postGenerateReport(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const report = await generateAutoReport(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ report });
}

export async function getReport(req, res) {
  assertDesignTenant(req);
  const { DesignMarketingReport } = await import("../models/DesignMarketingReport.js");
  const report = await DesignMarketingReport.findOne({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    _id: req.params.id,
  }).lean();
  if (!report) throw ApiError.notFound("Report not found");
  return res.json({ report: { ...report, id: String(report._id) } });
}

export async function postPlan(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  if (!req.body?.title?.trim()) throw ApiError.badRequest("title required");
  const plan = await createMarketingPlan(req.user.tenantId, req.workspace._id, req.user._id, req.body);
  return res.status(201).json({ plan });
}

export async function patchPlan(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const plan = await updateMarketingPlan(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.id,
    req.body
  );
  if (!plan) throw ApiError.notFound("Plan not found");
  return res.json({ plan });
}

export async function postDuplicatePlan(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const plan = await duplicateMarketingPlan(req.user.tenantId, req.workspace._id, req.user._id, req.params.id);
  if (!plan) throw ApiError.notFound("Plan not found");
  return res.status(201).json({ plan });
}

export async function patchArchivePlan(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const plan = await archiveMarketingPlan(req.user.tenantId, req.workspace._id, req.params.id);
  if (!plan) throw ApiError.notFound("Plan not found");
  return res.json({ plan });
}

export async function postLaunchWorkflow(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const approvals = await submitLaunchApprovalWorkflow(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.campaignId,
    req.body
  );
  return res.status(201).json({ approvals });
}

export async function patchBudgetRequestReview(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  const { status } = req.body || {};
  if (!["approved", "rejected", "modified"].includes(status)) {
    throw ApiError.badRequest("status must be approved, rejected, or modified");
  }
  const request = await reviewBudgetRequest(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.params.id,
    req.body
  );
  if (!request) throw ApiError.notFound("Budget request not found");
  return res.json({ request });
}

export async function getContentCalendar(req, res) {
  assertDesignTenant(req);
  const calendar = await getMarketingContentCalendar(
    req.user.tenantId,
    req.workspace._id,
    { from: req.query.from, to: req.query.to }
  );
  return res.json(calendar);
}

export async function postContentPost(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  if (!req.body?.title?.trim()) throw ApiError.badRequest("title required");
  if (!req.body?.scheduledAt) throw ApiError.badRequest("scheduledAt required");
  const post = await marketingCreateContentPost(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ post });
}

export async function postCreativeRequest(req, res) {
  assertDesignTenant(req);
  assertMarketingManager(req);
  if (!req.body?.title?.trim()) throw ApiError.badRequest("title required");
  const request = await marketingCreateCreativeRequest(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
    req.body
  );
  return res.status(201).json({ request });
}
