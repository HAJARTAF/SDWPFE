import * as hrService from "../services/hrService.js";
import { searchHrWorkspace } from "../services/hrSearchService.js";
import { assertHrTenant } from "../middleware/hrMiddleware.js";

function withHr(handler) {
  return async (req, res) => {
    assertHrTenant(req);
    const result = await handler(req, res);
    if (result !== undefined) return res.json(result);
  };
}

export const getHub = withHr((req) => hrService.getHrHub(req));
export const listEmployees = withHr(async (req) => ({ employees: await hrService.listEmployees(req) }));
export const createEmployee = withHr(async (req) => ({ employee: await hrService.createEmployee(req) }));
export const provisionEmployee = withHr((req) => hrService.provisionEmployee(req));
export const updateEmployee = withHr(async (req) => ({
  employee: await hrService.updateEmployee(req),
}));
export const deleteEmployee = withHr((req) => hrService.deleteEmployee(req));
export const getEmployeeHistory = withHr((req) => hrService.getEmployeeHistory(req));
export const getMyProfile = withHr(async (req) => ({
  employee: await hrService.getMyEmployeeProfile(req),
}));
export const updateMyProfile = withHr(async (req) => ({
  employee: await hrService.updateMyEmployeeProfile(req),
}));
export const listAttendance = withHr(async (req) => ({
  attendance: await hrService.listAttendance(req),
}));
export const clockIn = withHr(async (req) => ({ attendance: await hrService.clockIn(req) }));
export const clockOut = withHr(async (req) => ({ attendance: await hrService.clockOut(req) }));
export const listLeaves = withHr(async (req) => ({ leaves: await hrService.listLeaves(req) }));
export const requestLeave = withHr(async (req) => ({ leave: await hrService.requestLeave(req) }));
export const approveLeave = withHr(async (req) => ({ leave: await hrService.approveLeave(req) }));
export const rejectLeave = withHr(async (req) => ({ leave: await hrService.rejectLeave(req) }));
export const cancelLeave = withHr(async (req) => ({ leave: await hrService.cancelLeave(req) }));
export const listPayroll = withHr(async (req) => ({ payroll: await hrService.listPayroll(req) }));
export const generatePayroll = withHr(async (req) => ({ payroll: await hrService.generatePayroll(req) }));
export const markPayrollPaid = withHr(async (req) => ({
  payroll: await hrService.markPayrollPaid(req),
}));
export const listDocuments = withHr(async (req) => ({ documents: await hrService.listDocuments(req) }));
export const uploadDocument = withHr(async (req) => ({ document: await hrService.uploadDocument(req) }));
export const archiveDocument = withHr(async (req) => ({
  document: await hrService.archiveDocument(req),
}));
export const listRecruitments = withHr(async (req) => ({
  recruitments: await hrService.listRecruitments(req),
}));
export const createRecruitment = withHr(async (req) => ({
  recruitment: await hrService.createRecruitment(req),
}));
export const updateRecruitment = withHr(async (req) => ({
  recruitment: await hrService.updateRecruitment(req),
}));
export const deleteRecruitment = withHr((req) => hrService.deleteRecruitment(req));
export const listCandidates = withHr(async (req) => ({
  candidates: await hrService.listCandidates(req),
}));
export const createCandidate = withHr(async (req) => ({
  candidate: await hrService.createCandidate(req),
}));
export const updateCandidate = withHr(async (req) => ({
  candidate: await hrService.updateCandidate(req),
}));
export const listHrRequests = withHr(async (req) => ({ requests: await hrService.listHrRequests(req) }));
export const createHrRequest = withHr(async (req) => ({ request: await hrService.createHrRequest(req) }));
export const reviewHrRequest = withHr(async (req) => ({
  request: await hrService.reviewHrRequest(req),
}));
export const listEvaluations = withHr(async (req) => ({
  evaluations: await hrService.listEvaluations(req),
}));
export const createEvaluation = withHr(async (req) => ({
  evaluation: await hrService.createEvaluation(req),
}));
export const listTasks = withHr(async (req) => ({ tasks: await hrService.listTasks(req) }));
export const createTask = withHr(async (req) => ({ task: await hrService.createTask(req) }));
export const updateTask = withHr(async (req) => ({ task: await hrService.updateTask(req) }));
export const listAnnouncements = withHr(async (req) => ({
  announcements: await hrService.listAnnouncements(req),
}));
export const createAnnouncement = withHr(async (req) => ({
  announcement: await hrService.createAnnouncement(req),
}));
export const listMeetings = withHr(async (req) => ({ meetings: await hrService.listMeetings(req) }));
export const getMeeting = withHr(async (req) => ({ meeting: await hrService.getMeeting(req) }));
export const createMeeting = withHr(async (req) => ({ meeting: await hrService.createMeeting(req) }));
export const listDepartments = withHr(async (req) => ({
  departments: await hrService.listDepartments(req),
}));
export const createDepartment = withHr(async (req) => ({
  department: await hrService.createDepartment(req),
}));
export const listNotifications = withHr(async (req) => ({
  notifications: await hrService.listNotifications(req),
}));
export const getNotificationDetail = withHr(async (req) => hrService.getNotificationDetail(req));
export const markNotificationsRead = withHr((req) => hrService.markNotificationsRead(req));
export const searchHr = withHr((req) => searchHrWorkspace(req));
export const listAuditEvents = withHr(async (req) => ({
  events: await hrService.listAuditEvents(req),
}));
