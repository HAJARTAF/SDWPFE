import * as startupService from "../services/startupService.js";
import { assertStartupTenant } from "../middleware/startupMiddleware.js";

function withStartup(handler) {
  return async (req, res) => {
    assertStartupTenant(req);
    const result = await handler(req, res);
    if (result !== undefined) return res.json(result);
  };
}

export const getHub = withStartup((req) => startupService.getStartupHub(req));
export const listProjects = withStartup(async (req) => ({
  projects: await startupService.listProjects(req),
}));
export const createProject = withStartup(async (req) => {
  const project = await startupService.createProject(req);
  return { project };
});
export const updateProject = withStartup(async (req) => {
  const project = await startupService.updateProject(req);
  return { project };
});
export const deleteProject = withStartup((req) => startupService.deleteProject(req));
export const listSprints = withStartup(async (req) => ({
  sprints: await startupService.listSprints(req),
}));
export const createSprint = withStartup(async (req) => {
  const sprint = await startupService.createSprint(req);
  return { sprint };
});
export const updateSprint = withStartup(async (req) => {
  const sprint = await startupService.updateSprint(req);
  return { sprint };
});
export const listTasks = withStartup(async (req) => ({
  tasks: await startupService.listTasks(req),
}));
export const createTask = withStartup(async (req) => {
  const task = await startupService.createTask(req);
  return { task };
});
export const updateTask = withStartup(async (req) => {
  const task = await startupService.updateTask(req);
  return { task };
});
export const addTaskComment = withStartup(async (req) => {
  const task = await startupService.addTaskComment(req);
  return { task };
});
export const listBugs = withStartup(async (req) => ({
  bugs: await startupService.listBugs(req),
}));
export const createBug = withStartup(async (req) => {
  const bug = await startupService.createBug(req);
  return { bug };
});
export const updateBug = withStartup(async (req) => {
  const bug = await startupService.updateBug(req);
  return { bug };
});
export const listDeployments = withStartup(async (req) => ({
  deployments: await startupService.listDeployments(req),
}));
export const createDeployment = withStartup(async (req) => {
  const deployment = await startupService.createDeployment(req);
  return { deployment };
});
export const listRoadmap = withStartup(async (req) => ({
  roadmap: await startupService.listRoadmap(req),
}));
export const createRoadmapItem = withStartup(async (req) => {
  const item = await startupService.createRoadmapItem(req);
  return { item };
});
export const updateRoadmapItem = withStartup(async (req) => {
  const item = await startupService.updateRoadmapItem(req);
  return { item };
});
export const listKpis = withStartup(async (req) => ({
  kpis: await startupService.listKpis(req),
}));
export const createKpi = withStartup(async (req) => {
  const kpi = await startupService.createKpi(req);
  return { kpi };
});
export const updateKpi = withStartup(async (req) => {
  const kpi = await startupService.updateKpi(req);
  return { kpi };
});
export const deleteKpi = withStartup(async (req) => {
  return startupService.deleteKpi(req);
});
export const listDailyLogs = withStartup(async (req) => ({
  dailyLogs: await startupService.listDailyLogs(req),
}));
export const upsertDailyLog = withStartup(async (req) => {
  const dailyLog = await startupService.upsertDailyLog(req);
  return { dailyLog };
});
export const listMeetings = withStartup(async (req) => ({
  meetings: await startupService.listMeetings(req),
}));
export const createMeeting = withStartup(async (req) => {
  const meeting = await startupService.createMeeting(req);
  return { meeting };
});
export const updateMeeting = withStartup(async (req) => {
  const meeting = await startupService.updateMeeting(req);
  return { meeting };
});
export const listDocuments = withStartup(async (req) => ({
  documents: await startupService.listDocuments(req),
}));
export const createDocument = withStartup(async (req) => {
  const document = await startupService.createDocument(req);
  return { document };
});
export const uploadDocument = withStartup(async (req) => {
  const document = await startupService.uploadDocument(req);
  return { document };
});
export const listNotifications = withStartup(async (req) => ({
  notifications: await startupService.listNotifications(req),
}));
export const markNotificationsRead = withStartup((req) => startupService.markNotificationsRead(req));
export const listActivity = withStartup(async (req) => ({
  activity: await startupService.listActivity(req),
}));
export const generateInvestorReport = withStartup((req) => startupService.generateInvestorReport(req));
export const generateProjectReport = withStartup((req) => startupService.generateProjectReport(req));
export const listTeams = withStartup(async (req) => ({
  teams: await startupService.listTeams(req),
}));
export const createTeam = withStartup(async (req) => {
  const team = await startupService.createTeam(req);
  return { team };
});
export const updateTeam = withStartup(async (req) => {
  const team = await startupService.updateTeam(req);
  return { team };
});
export const deleteTeam = withStartup((req) => startupService.deleteTeam(req));
export const assignProjectToTeam = withStartup((req) => startupService.assignProjectToTeam(req));
export const ensureProjectConversation = withStartup((req) =>
  startupService.ensureProjectConversation(req),
);
export const listPresence = withStartup(async (req) => ({
  presence: await startupService.listPresence(req),
}));
