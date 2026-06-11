/**
 * SDW API client.
 *
 * One thin wrapper around `fetch` that:
 *   - Prepends VITE_API_URL.
 *   - Sends `credentials: "include"` so the backend's httpOnly auth cookie
 *     gets attached on every call.
 *   - Also attaches `Authorization: Bearer …` from localStorage when present,
 *     so the API works in dev tools / curl-style flows too.
 *   - Surfaces backend error shapes (ApiError) as proper JS errors.
 *
 * Endpoint helpers (`api.auth.login`, `api.workspaces.list`, …) below
 * give each route a typed call-site without dragging in a heavy client lib.
 */

/**
 * Backend base URL.
 * - Dev: default http://localhost:5000 so SSR + browser reach Express (CORS allows :8080).
 * - Or leave VITE_API_URL empty and use Vite proxy (/api → :5000) in the browser only.
 */
const API_URL = (
  import.meta.env.VITE_API_URL?.trim() || (import.meta.env.DEV ? "http://localhost:5000" : "")
).replace(/\/$/, "");
const TOKEN_KEY = "sdw_token";

/* -------------------- types -------------------- */

export type PlatformRole = "SuperAdmin" | "Admin" | "Manager" | "Contributor";

export interface User {
  id: string;
  name: string;
  email: string;
  role: PlatformRole;
  tenantId: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Tenant {
  id: string;
  companyName: string;
  sector: "education" | "startup" | "hr" | "custom";
  plan: "free" | "pro" | "enterprise";
  ownerId?: string | null;
}

export type WorkspaceType = "department" | "team" | "class" | "grade" | "group" | "other";

export interface Workspace {
  id: string;
  tenantId: string;
  name: string;
  description?: string;
  type: WorkspaceType;
  parentWorkspaceId: string | null;
  dashboardConfig?: { enabledModules?: string[]; sectorOverride?: string };
  schedule?: Array<{
    day: string;
    startTime?: string;
    endTime?: string;
    subject?: string;
    room?: string;
  }>;
  archivedAt: string | null;
  createdAt?: string;
}

export type WorkspaceRole =
  | "owner"
  | "admin"
  | "manager"
  | "teacher"
  | "member"
  | "student"
  | "viewer";

export interface AccessCapabilities {
  manageWorkspace: boolean;
  inviteMembers: boolean;
  tasksWrite: boolean;
  docsWrite: boolean;
  calendarWrite: boolean;
  messagesSend: boolean;
  analyticsView: boolean;
  gradesManage: boolean;
}

export interface ResponsibilityDetail {
  key: string;
  name: string;
  description: string;
  module: string;
}

/** Effective access envelope (role + permissions + responsibilities + visibility). */
export interface AccessInfo {
  workspaceRole: WorkspaceRole | "tenant-admin";
  roleLabel: string;
  permissions: string[];
  responsibilities: string[];
  responsibilityDetails?: ResponsibilityDetail[];
  dashboardVisibility: string[];
  messagingChannels: string[] | null;
  /** Education: course names this teacher teaches (empty for students/parents). */
  teachingCourses?: string[];
  capabilities: AccessCapabilities;
  scope: { tenantId: string; workspaceId: string; sector: string };
}

export interface WorkspaceWithAccess {
  workspace: Workspace;
  access: AccessInfo;
  membership?: {
    workspaceRole: WorkspaceRole;
    permissions: string[];
    dashboardVisibility: string[];
    responsibilities: string[];
  };
}

export interface UserHubResponse {
  tenant: Tenant;
  isPlatformAdmin: boolean;
  workspaces: WorkspaceWithAccess[];
  summary: {
    workspaceCount: number;
    conversationCount: number;
    upcomingTasks: number;
    upcomingMeetings: number;
  };
}

export interface Invitation {
  id: string;
  email: string;
  name?: string;
  role: PlatformRole;
  workspaceAccess: Array<{
    workspaceId: string;
    workspaceRole?: WorkspaceRole;
    permissions?: string[];
    dashboardVisibility?: string[];
    responsibilities?: string[];
  }>;
  invitedBy: string | { id: string; name: string; email: string };
  expiresAt: string;
  acceptedAt: string | null;
  status: "pending" | "accepted" | "revoked" | "expired";
  createdAt: string;
  // Only present on creation:
  token?: string;
  acceptUrl?: string;
  // Only present from public lookup:
  tenant?: Tenant | null;
  workspaces?: Workspace[];
  /** Present on create response when invite email is sent (or attempted). */
  emailSent?: boolean;
  emailError?: string | null;
}

export interface AuthResponse {
  token: string;
  user: User;
  tenant: Tenant | null;
}

/* -------------------- core fetch -------------------- */

export class ApiClientError extends Error {
  status: number;
  details?: unknown;
  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE" | "PUT";
  body?: unknown;
  /** When true, do NOT attach the auth token (used for /accept etc.). */
  anonymous?: boolean;
}

/** Resolve relative upload paths to the API origin. */
export function resolveUploadUrl(fileUrl?: string | null): string {
  if (!fileUrl) return "";
  if (fileUrl.startsWith("http://") || fileUrl.startsWith("https://")) return fileUrl;
  const base = API_URL.replace(/\/$/, "");
  return `${base}${fileUrl.startsWith("/") ? fileUrl : `/${fileUrl}`}`;
}

async function uploadFormData<T>(path: string, form: FormData): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers,
    credentials: "include",
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiClientError(
      (data as { message?: string }).message ?? res.statusText,
      res.status,
      data,
    );
  }
  return data as T;
}

async function downloadFile(path: string, fallbackFilename: string) {
  const headers: Record<string, string> = {};
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_URL}${path}`, { headers, credentials: "include" });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const data = await res.json();
      message = (data as { message?: string }).message ?? message;
    } catch {
      /* binary error body */
    }
    throw new ApiClientError(message, res.status);
  }
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] ?? fallbackFilename;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, anonymous } = opts;

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  if (!anonymous && typeof window !== "undefined") {
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      credentials: "include",
      cache: "no-store",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    // Network-level failure (server down, CORS, etc.)
    throw new ApiClientError(
      `Network error contacting ${API_URL}${path}`,
      0,
      err instanceof Error ? err.message : String(err),
    );
  }

  if (res.status === 204) return undefined as T;

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const errBody =
      (data && typeof data === "object"
        ? (data as { error?: { message?: string; details?: unknown } }).error
        : null) || null;
    throw new ApiClientError(
      errBody?.message || `Request failed: ${res.status}`,
      res.status,
      errBody?.details,
    );
  }
  return data as T;
}

/* -------------------- token helpers -------------------- */

export const tokenStore = {
  get() {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(TOKEN_KEY);
  },
  set(token: string) {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(TOKEN_KEY, token);
  },
  clear() {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(TOKEN_KEY);
  },
};

/* -------------------- typed endpoint helpers -------------------- */

export const api = {
  auth: {
    register(input: {
      name: string;
      email: string;
      password: string;
      companyName: string;
      sector: Tenant["sector"];
    }) {
      return request<AuthResponse>("/api/auth/register", {
        method: "POST",
        body: input,
        anonymous: true,
      });
    },
    login(input: { email: string; password: string }) {
      return request<AuthResponse>("/api/auth/login", {
        method: "POST",
        body: input,
        anonymous: true,
      });
    },
    me() {
      return request<{ user: User; tenant: Tenant | null }>("/api/auth/me");
    },
    logout() {
      return request<{ ok: true }>("/api/auth/logout", { method: "POST" });
    },
  },

  invitations: {
    getByToken(token: string) {
      return request<{ invitation: Invitation }>(`/api/invitations/by-token/${token}`, {
        anonymous: true,
      });
    },
    accept(input: { token: string; password: string; name?: string }) {
      return request<AuthResponse>("/api/invitations/accept", {
        method: "POST",
        body: input,
        anonymous: true,
      });
    },
    create(input: {
      email: string;
      name?: string;
      role?: PlatformRole;
      workspaceAccess?: Array<{
        workspaceId: string;
        workspaceRole?: WorkspaceRole;
        permissions?: string[];
        dashboardVisibility?: string[];
      }>;
      expiresInMs?: number;
    }) {
      return request<{
        invitation: Invitation;
        emailSent?: boolean;
        emailError?: string;
      }>("/api/invitations", { method: "POST", body: input });
    },
    list(status?: Invitation["status"]) {
      const qs = status ? `?status=${status}` : "";
      return request<{ invitations: Invitation[] }>(`/api/invitations${qs}`);
    },
    revoke(id: string) {
      return request<{ invitation: Invitation }>(`/api/invitations/${id}`, { method: "DELETE" });
    },
  },

  workspaces: {
    list(opts?: { parent?: string | null; type?: WorkspaceType }) {
      const q = new URLSearchParams();
      if (opts?.parent === null) q.set("parent", "null");
      else if (opts?.parent) q.set("parent", opts.parent);
      if (opts?.type) q.set("type", opts.type);
      const qs = q.toString();
      return request<{ workspaces: Workspace[] }>(`/api/workspaces${qs ? `?${qs}` : ""}`);
    },
    get(id: string) {
      return request<{ workspace: Workspace; access: AccessInfo | null }>(`/api/workspaces/${id}`);
    },
    create(input: {
      name: string;
      type?: WorkspaceType;
      description?: string;
      parentWorkspaceId?: string;
      dashboardConfig?: Workspace["dashboardConfig"];
      schedule?: Workspace["schedule"];
    }) {
      return request<{ workspace: Workspace }>("/api/workspaces", { method: "POST", body: input });
    },
    listMembers(workspaceId: string, role?: WorkspaceRole) {
      const qs = role ? `?role=${role}` : "";
      return request<{
        members: Array<{
          id: string;
          workspaceRole: WorkspaceRole;
          permissions: string[];
          dashboardVisibility: string[];
          user: { id: string; name: string; email: string; role: PlatformRole };
        }>;
      }>(`/api/workspaces/${workspaceId}/members${qs}`);
    },
    search(workspaceId: string, q: string) {
      const params = new URLSearchParams({ q });
      return request<{
        results: Array<{
          kind: string;
          id: string;
          title: string;
          subtitle?: string;
          href: string;
        }>;
      }>(`/api/workspaces/${workspaceId}/search?${params}`);
    },
  },

  careers: {
    getJob(jobId: string) {
      return request<{
        job: {
          id: string;
          title: string;
          description?: string;
          location?: string;
          employmentType?: string;
          salaryRange?: string;
          departmentName?: string;
        };
        company: { name: string; workspaceName?: string };
      }>(`/api/careers/jobs/${jobId}`);
    },
    apply(
      jobId: string,
      body: {
        fullName: string;
        email: string;
        phone?: string;
        coverLetter?: string;
        cv?: File | null;
      },
    ) {
      const form = new FormData();
      form.append("fullName", body.fullName);
      form.append("email", body.email);
      if (body.phone) form.append("phone", body.phone);
      if (body.coverLetter) form.append("coverLetter", body.coverLetter);
      if (body.cv) form.append("cv", body.cv);
      return uploadFormData<{ ok: boolean; candidateId: string }>(
        `/api/careers/jobs/${jobId}/apply`,
        form,
      );
    },
  },

  users: {
    me: {
      workspaces() {
        return request<{ workspaces: WorkspaceWithAccess[] }>("/api/users/me/workspaces");
      },
      hub() {
        return request<UserHubResponse>("/api/users/me/hub");
      },
      catalog() {
        return request<{
          permissions: Array<{ name: string; module: string; actions: string[] }>;
          responsibilities: Array<{
            key: string;
            name: string;
            description: string;
            module: string;
          }>;
        }>("/api/users/me/catalog");
      },
    },
    list(opts?: { role?: PlatformRole; q?: string }) {
      const q = new URLSearchParams();
      if (opts?.role) q.set("role", opts.role);
      if (opts?.q) q.set("q", opts.q);
      const qs = q.toString();
      return request<{ users: User[] }>(`/api/users${qs ? `?${qs}` : ""}`);
    },
  },

  conversations: {
    list() {
      return request<{
        conversations: Array<{
          id: string;
          type: "direct" | "group" | "workspace";
          channelKind?: string;
          name?: string;
          participants: Array<{ id: string; name: string; email: string }>;
          workspaceId?: { id: string; name: string; type: WorkspaceType } | null;
          lastMessageAt: string | null;
          lastMessagePreview: string | null;
          unreadCount: number;
        }>;
      }>("/api/conversations");
    },
    create(body: {
      type: "direct" | "group" | "channel";
      participantIds: string[];
      name?: string;
      workspaceId?: string;
      channelKind?: string;
    }) {
      return request<{
        conversation: {
          id: string;
          type: string;
          channelKind?: string;
          name?: string;
        };
      }>("/api/conversations", { method: "POST", body });
    },
    forWorkspace(workspaceId: string) {
      return request<{
        conversation: { id: string; type: string; channelKind?: string; name?: string };
      }>(`/api/conversations/workspace/${workspaceId}`);
    },
    listWorkspaceChannels(workspaceId: string) {
      return request<{
        conversations: Array<{
          id: string;
          type: string;
          channelKind?: string;
          name?: string;
          linkedStartupProjectId?: string;
          linkedStartupTeamId?: string;
          unreadCount?: number;
          lastMessagePreview?: string | null;
        }>;
      }>(`/api/workspaces/${workspaceId}/channels`);
    },
    ensureChannel(
      workspaceId: string,
      body: { channelKind: string; name: string; participantIds?: string[] },
    ) {
      return request<{ conversation: { id: string; channelKind?: string; name?: string } }>(
        `/api/workspaces/${workspaceId}/channels`,
        { method: "POST", body },
      );
    },
    markRead(conversationId: string) {
      return request<void>(`/api/conversations/${conversationId}/read`, { method: "POST" });
    },
    listMessages(conversationId: string, opts?: { before?: string; limit?: number }) {
      const q = new URLSearchParams();
      if (opts?.before) q.set("before", opts.before);
      if (opts?.limit) q.set("limit", String(opts.limit));
      const qs = q.toString();
      return request<{
        messages: Array<{
          id: string;
          content: string;
          senderId: { id: string; name: string; email: string };
          attachments: unknown[];
          readBy: string[];
          createdAt: string;
        }>;
      }>(`/api/conversations/${conversationId}/messages${qs ? `?${qs}` : ""}`);
    },
    send(conversationId: string, body: { content?: string; attachments?: unknown[] }) {
      return request<{ message: { id: string; createdAt: string } }>(
        `/api/conversations/${conversationId}/messages`,
        { method: "POST", body },
      );
    },
  },

  studentEducation: {
    getHub(workspaceId: string) {
      return request<StudentEducationHub>(`/api/workspaces/${workspaceId}/student/hub`);
    },
    timetable(workspaceId: string) {
      return request<{
        className: string;
        classWorkspaceId: string | null;
        hasOfficialTimetable: boolean;
        slots: StudentTimetableSlot[];
        todayClasses: StudentTimetableSlot[];
      }>(`/api/workspaces/${workspaceId}/student/timetable`);
    },
    dashboard(workspaceId: string) {
      return request<{
        stats: {
          pendingAssignments: number;
          upcomingExams: number;
          weightedAverage: number | null;
          gpa: number | null;
          attendanceRate: number | null;
          unreadNotifications: number;
        };
        upcomingExams: StudentExam[];
        upcomingEvents: StudentCalendarEvent[];
        recentAssignments: StudentAssignment[];
        gradeSummary: GradeSummary;
      }>(`/api/workspaces/${workspaceId}/student/dashboard`);
    },
    calendar(workspaceId: string, opts?: { date?: string; from?: string; to?: string }) {
      const q = new URLSearchParams();
      if (opts?.date) q.set("date", opts.date);
      if (opts?.from) q.set("from", opts.from);
      if (opts?.to) q.set("to", opts.to);
      const qs = q.toString();
      return request<{ events: StudentCalendarEvent[]; from: string; to: string }>(
        `/api/workspaces/${workspaceId}/student/calendar${qs ? `?${qs}` : ""}`,
      );
    },
    assignments(workspaceId: string) {
      return request<{ assignments: StudentAssignment[] }>(
        `/api/workspaces/${workspaceId}/student/assignments`,
      );
    },
    assignment(workspaceId: string, assignmentId: string) {
      return request<{ assignment: StudentAssignment; submission: AssignmentSubmission | null }>(
        `/api/workspaces/${workspaceId}/student/assignments/${assignmentId}`,
      );
    },
    submitAssignment(
      workspaceId: string,
      assignmentId: string,
      body: { files: Array<{ name: string; mimeType?: string; dataUrl: string }>; note?: string },
    ) {
      return request<{ submission: AssignmentSubmission; assignment: StudentAssignment }>(
        `/api/workspaces/${workspaceId}/student/assignments/${assignmentId}/submit`,
        { method: "POST", body },
      );
    },
    grades(workspaceId: string) {
      return request<{ grades: StudentGrade[]; summary: GradeSummary }>(
        `/api/workspaces/${workspaceId}/student/grades`,
      );
    },
    exams(workspaceId: string) {
      return request<{ exams: StudentExam[] }>(`/api/workspaces/${workspaceId}/student/exams`);
    },
    attendance(workspaceId: string) {
      return request<{
        records: AttendanceRecord[];
        summary: {
          rate: number;
          total: number;
          present: number;
          absences: number;
          late: number;
          excused: number;
        };
        byCourse: Array<{ course: string; present: number; total: number; rate: number }>;
      }>(`/api/workspaces/${workspaceId}/student/attendance`);
    },
    documents(workspaceId: string, opts?: { course?: string; category?: string; sort?: string }) {
      const q = new URLSearchParams();
      if (opts?.course) q.set("course", opts.course);
      if (opts?.category) q.set("category", opts.category);
      if (opts?.sort) q.set("sort", opts.sort);
      const qs = q.toString();
      return request<StudentDocumentCenter>(
        `/api/workspaces/${workspaceId}/student/documents${qs ? `?${qs}` : ""}`,
      );
    },
    notifications(workspaceId: string) {
      return request<{ notifications: StudentNotification[]; unreadCount: number }>(
        `/api/workspaces/${workspaceId}/student/notifications`,
      );
    },
    markNotificationRead(workspaceId: string, id: string) {
      return request<{ notification: StudentNotification }>(
        `/api/workspaces/${workspaceId}/student/notifications/${id}/read`,
        { method: "PATCH" },
      );
    },
    markAllNotificationsRead(workspaceId: string) {
      return request<void>(`/api/workspaces/${workspaceId}/student/notifications/read-all`, {
        method: "POST",
      });
    },
    familyHub(workspaceId: string) {
      return request<StudentFamilyHub>(`/api/workspaces/${workspaceId}/student/family`);
    },
    ensureParentThread(workspaceId: string, parentUserId: string) {
      return request<{ conversation: { id: string; name: string; channelKind: string } }>(
        `/api/workspaces/${workspaceId}/student/messages/parent-thread`,
        { method: "POST", body: { parentUserId } },
      );
    },
    ensureTeacherThread(workspaceId: string, teacherUserId: string) {
      return request<{ conversation: { id: string; name: string; channelKind: string } }>(
        `/api/workspaces/${workspaceId}/student/messages/teacher-thread`,
        { method: "POST", body: { teacherUserId } },
      );
    },
    requests(workspaceId: string) {
      return request<{ requests: EducationRequestRow[] }>(
        `/api/workspaces/${workspaceId}/student/requests`,
      );
    },
    createRequest(workspaceId: string, body: Partial<EducationRequestRow> & { title: string }) {
      return request<{ request: EducationRequestRow }>(
        `/api/workspaces/${workspaceId}/student/requests`,
        { method: "POST", body },
      );
    },
  },

  teacherEducation: {
    getHub(workspaceId: string) {
      return request<TeacherEducationHub>(`/api/workspaces/${workspaceId}/teacher/hub`);
    },
    calendar(workspaceId: string, opts?: { date?: string; from?: string; to?: string }) {
      const q = new URLSearchParams();
      if (opts?.date) q.set("date", opts.date);
      if (opts?.from) q.set("from", opts.from);
      if (opts?.to) q.set("to", opts.to);
      const qs = q.toString();
      return request<{ events: TeacherWorkspaceEvent[] }>(
        `/api/workspaces/${workspaceId}/teacher/calendar${qs ? `?${qs}` : ""}`,
      );
    },
    createCalendarEvent(
      workspaceId: string,
      body: Partial<TeacherWorkspaceEvent> & {
        title: string;
        eventType: string;
        startAt: string;
        endAt: string;
      },
    ) {
      return request<TeacherWorkspaceEvent>(`/api/workspaces/${workspaceId}/teacher/calendar`, {
        method: "POST",
        body,
      });
    },
    assignments(workspaceId: string) {
      return request<{ assignments: TeacherClassAssignment[] }>(
        `/api/workspaces/${workspaceId}/teacher/assignments`,
      );
    },
    assignmentSubmissions(workspaceId: string, classAssignmentId: string) {
      return request<{ rows: TeacherSubmissionRow[] }>(
        `/api/workspaces/${workspaceId}/teacher/assignments/${classAssignmentId}/submissions`,
      );
    },
    upsertExamGrades(
      workspaceId: string,
      examId: string,
      body: {
        entries: Array<{ studentId: string; grade: number; comment?: string; maxGrade?: number }>;
        publishToStudents?: boolean;
      },
    ) {
      return request<{ grades: unknown[] }>(
        `/api/workspaces/${workspaceId}/teacher/exams/${examId}/grades`,
        { method: "PATCH", body },
      );
    },
    createAnnouncement(
      workspaceId: string,
      body: {
        title: string;
        content: string;
        pinned?: boolean;
        audience?: string;
        audienceTargets?: Array<{ type: string; workspaceId?: string | null }>;
      },
    ) {
      return request<TeacherAnnouncement>(`/api/workspaces/${workspaceId}/teacher/announcements`, {
        method: "POST",
        body,
      });
    },
    updateAnnouncement(
      workspaceId: string,
      announcementId: string,
      body: Partial<TeacherAnnouncement> & {
        audienceTargets?: Array<{ type: string; workspaceId?: string | null }>;
      },
    ) {
      return request<TeacherAnnouncement>(
        `/api/workspaces/${workspaceId}/teacher/announcements/${announcementId}`,
        { method: "PATCH", body },
      );
    },
    archiveAnnouncement(workspaceId: string, announcementId: string) {
      return request<TeacherAnnouncement>(
        `/api/workspaces/${workspaceId}/teacher/announcements/${announcementId}/archive`,
        { method: "PATCH" },
      );
    },
    deleteAnnouncement(workspaceId: string, announcementId: string) {
      return request<{ ok: boolean }>(
        `/api/workspaces/${workspaceId}/teacher/announcements/${announcementId}`,
        { method: "DELETE" },
      );
    },
    students(workspaceId: string) {
      return request<{ students: TeacherStudentRow[] }>(
        `/api/workspaces/${workspaceId}/teacher/students`,
      );
    },
    createAssignment(
      workspaceId: string,
      body: {
        title: string;
        course: string;
        description?: string;
        deadline: string;
        submissionRequired?: boolean;
      },
    ) {
      return request<TeacherClassAssignment>(`/api/workspaces/${workspaceId}/teacher/assignments`, {
        method: "POST",
        body,
      });
    },
    gradeSubmission(
      workspaceId: string,
      assignmentId: string,
      body: { grade?: string; maxGrade?: string; teacherComment?: string; status?: string },
    ) {
      return request<unknown>(
        `/api/workspaces/${workspaceId}/teacher/assignments/submissions/${assignmentId}/grade`,
        { method: "PATCH", body },
      );
    },
    attendanceRoster(
      workspaceId: string,
      opts: {
        date: string;
        course: string;
        sessionId?: string;
        classId?: string;
        groupId?: string;
      },
    ) {
      const q = new URLSearchParams({ date: opts.date, course: opts.course });
      if (opts.sessionId) q.set("sessionId", opts.sessionId);
      if (opts.classId) q.set("classId", opts.classId);
      if (opts.groupId) q.set("groupId", opts.groupId);
      return request<{
        date: string;
        course: string;
        sessionId?: string | null;
        roster: Array<{
          studentId: string;
          studentName: string;
          status: string | null;
          note: string;
          justified: boolean;
        }>;
      }>(`/api/workspaces/${workspaceId}/teacher/attendance/roster?${q}`);
    },
    bulkAttendance(
      workspaceId: string,
      body: {
        date: string;
        course: string;
        entries: Array<{
          studentId: string;
          status: string;
          note?: string;
          justified?: boolean;
        }>;
        session: {
          id: string;
          title?: string;
          subject?: string;
          classId?: string | null;
          groupId?: string | null;
          startTime?: string;
          endTime?: string;
        };
      },
    ) {
      return request<{ saved: number }>(`/api/workspaces/${workspaceId}/teacher/attendance/bulk`, {
        method: "POST",
        body,
      });
    },
    uploadDocument(
      workspaceId: string,
      body: {
        title: string;
        description?: string;
        course?: string;
        mimeType?: string;
        dataUrl?: string;
        fileName?: string;
        size?: number;
        destinationType: string;
        destinationIds: string[];
      },
    ) {
      return request<{ classDocumentId: string; count: number; destinationType: string }>(
        `/api/workspaces/${workspaceId}/teacher/documents`,
        { method: "POST", body },
      );
    },
    parentLinks(workspaceId: string) {
      return request<{
        links: Array<{
          id: string;
          studentId: string;
          studentName: string;
          parentUserId: string;
          parentName: string;
          parentEmail: string;
        }>;
      }>(`/api/workspaces/${workspaceId}/teacher/parent-links`);
    },
    studentParents(workspaceId: string, studentId: string) {
      return request<{ parents: Array<{ id: string; name: string; email: string }> }>(
        `/api/workspaces/${workspaceId}/teacher/students/${studentId}/parents`,
      );
    },
    ensureParentThread(workspaceId: string, body: { studentId: string; parentUserId: string }) {
      return request<{ conversation: { id: string; name: string; channelKind: string } }>(
        `/api/workspaces/${workspaceId}/teacher/messages/parent-thread`,
        { method: "POST", body },
      );
    },
    createParentNote(
      workspaceId: string,
      body: { studentId: string; parentUserId?: string; title: string; body: string },
    ) {
      return request<unknown>(`/api/workspaces/${workspaceId}/teacher/messages/parent-note`, {
        method: "POST",
        body,
      });
    },
    ensureStudentThread(workspaceId: string, studentId: string) {
      return request<{ conversation: { id: string; name: string; channelKind: string } }>(
        `/api/workspaces/${workspaceId}/teacher/messages/student-thread`,
        { method: "POST", body: { studentId } },
      );
    },
    requests(workspaceId: string) {
      return request<{ requests: EducationRequestRow[] }>(
        `/api/workspaces/${workspaceId}/teacher/requests`,
      );
    },
    createRequest(workspaceId: string, body: Partial<EducationRequestRow> & { title: string }) {
      return request<{ request: EducationRequestRow }>(
        `/api/workspaces/${workspaceId}/teacher/requests`,
        { method: "POST", body },
      );
    },
  },

  parentEducation: {
    getHub(workspaceId: string, studentId?: string) {
      const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
      return request<ParentEducationHub>(`/api/workspaces/${workspaceId}/parent/hub${qs}`);
    },
    calendar(workspaceId: string, opts?: { studentId?: string; date?: string }) {
      const q = new URLSearchParams();
      if (opts?.studentId) q.set("studentId", opts.studentId);
      if (opts?.date) q.set("date", opts.date);
      const qs = q.toString();
      return request<{ events: ParentCalendarEvent[] }>(
        `/api/workspaces/${workspaceId}/parent/calendar${qs ? `?${qs}` : ""}`,
      );
    },
    notifications(workspaceId: string, studentId?: string) {
      const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
      return request<{ notifications: ParentNotification[]; unreadCount: number }>(
        `/api/workspaces/${workspaceId}/parent/notifications${qs}`,
      );
    },
    markNotificationRead(workspaceId: string, id: string) {
      return request<{ notification: ParentNotification }>(
        `/api/workspaces/${workspaceId}/parent/notifications/${id}/read`,
        { method: "PATCH" },
      );
    },
    markAllNotificationsRead(workspaceId: string, studentId?: string) {
      const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
      return request<void>(`/api/workspaces/${workspaceId}/parent/notifications/read-all${qs}`, {
        method: "POST",
      });
    },
    teachers(workspaceId: string) {
      return request<{ teachers: ParentTeacherContact[] }>(
        `/api/workspaces/${workspaceId}/parent/teachers`,
      );
    },
    timetable(workspaceId: string, studentId?: string) {
      const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
      return request<{
        timetable: NonNullable<StudentEducationHub["timetable"]>;
      }>(`/api/workspaces/${workspaceId}/parent/timetable${qs}`);
    },
    ensureTeacherThread(
      workspaceId: string,
      body: { teacherUserId: string; studentId?: string },
    ) {
      return request<{ conversation: { id: string; name?: string; channelKind?: string } }>(
        `/api/workspaces/${workspaceId}/parent/messages/teacher-thread`,
        { method: "POST", body },
      );
    },
  },

  adminEducation: {
    getHub(workspaceId: string) {
      return request<AdminEducationHub>(`/api/workspaces/${workspaceId}/admin/hub`);
    },
    hierarchy(workspaceId: string) {
      return request<{ hierarchy: AdminHierarchy }>(
        `/api/workspaces/${workspaceId}/admin/hierarchy`,
      );
    },
    createGrade(workspaceId: string, body: { name: string; description?: string }) {
      return request<{ grade: Workspace }>(`/api/workspaces/${workspaceId}/admin/grades`, {
        method: "POST",
        body,
      });
    },
    createGroup(
      workspaceId: string,
      body: { name: string; description?: string; gradeId?: string; schedule?: unknown[] },
    ) {
      return request<{ group: Workspace }>(`/api/workspaces/${workspaceId}/admin/groups`, {
        method: "POST",
        body,
      });
    },
    groupDetail(workspaceId: string, groupId: string) {
      return request<AdminGroupDashboard>(`/api/workspaces/${workspaceId}/admin/groups/${groupId}`);
    },
    assignMember(
      workspaceId: string,
      groupId: string,
      body: { userId: string; workspaceRole: WorkspaceRole; teachingCourses?: string[] },
    ) {
      return request<{ access: unknown }>(
        `/api/workspaces/${workspaceId}/admin/groups/${groupId}/members`,
        { method: "POST", body },
      );
    },
    students(workspaceId: string, q?: string) {
      const qs = q ? `?q=${encodeURIComponent(q)}` : "";
      return request<{ students: AdminStudentRow[] }>(
        `/api/workspaces/${workspaceId}/admin/students${qs}`,
      );
    },
    teachers(workspaceId: string, q?: string) {
      const qs = q ? `?q=${encodeURIComponent(q)}` : "";
      return request<{ teachers: AdminTeacherRow[] }>(
        `/api/workspaces/${workspaceId}/admin/teachers${qs}`,
      );
    },
    parents(workspaceId: string) {
      return request<{ parents: AdminParentRow[] }>(`/api/workspaces/${workspaceId}/admin/parents`);
    },
    createParent(
      workspaceId: string,
      body: {
        name: string;
        email: string;
        password?: string;
        studentUserId: string;
        groupId: string;
        relationship?: string;
        contactPhone?: string;
        emergencyContact?: string;
        address?: string;
      },
    ) {
      return request<{
        parent: { id: string; name: string; email: string };
        student: { id: string; name: string };
        relation: unknown;
        className: string;
        created: boolean;
      }>(`/api/workspaces/${workspaceId}/admin/parents`, { method: "POST", body });
    },
    linkParent(
      workspaceId: string,
      body: {
        parentUserId: string;
        studentUserId: string;
        workspaceId?: string;
        relationship?: string;
      },
    ) {
      return request<unknown>(`/api/workspaces/${workspaceId}/admin/parents/link`, {
        method: "POST",
        body,
      });
    },
    attendance(workspaceId: string) {
      return request<AdminAttendanceReport>(`/api/workspaces/${workspaceId}/admin/attendance`);
    },
    exams(workspaceId: string) {
      return request<AdminExamsReport>(`/api/workspaces/${workspaceId}/admin/exams`);
    },
    analytics(workspaceId: string) {
      return request<AdminAnalyticsReport>(`/api/workspaces/${workspaceId}/admin/analytics`);
    },
    createAnnouncement(
      workspaceId: string,
      body: {
        title: string;
        content: string;
        pinned?: boolean;
        audience?: string;
        targetGradeId?: string;
        targetGroupId?: string;
        audienceTargets?: Array<{
          type: "all" | "students" | "teachers" | "parents" | "managers" | "grade" | "group";
          workspaceId?: string;
        }>;
      },
    ) {
      return request<unknown>(`/api/workspaces/${workspaceId}/admin/announcements`, {
        method: "POST",
        body,
      });
    },
    calendar(workspaceId: string) {
      return request<{ events: TeacherWorkspaceEvent[] }>(
        `/api/workspaces/${workspaceId}/admin/calendar`,
      );
    },
    createCalendarEvent(workspaceId: string, body: Record<string, unknown>) {
      return request<TeacherWorkspaceEvent>(`/api/workspaces/${workspaceId}/admin/calendar`, {
        method: "POST",
        body,
      });
    },
    createPerson(
      workspaceId: string,
      body: {
        name: string;
        email: string;
        password?: string;
        workspaceRole: WorkspaceRole;
        /** Single class (students, managers). */
        groupId?: string;
        /** One or more classes — required for teachers with multiple groups. */
        groupIds?: string[];
        teachingCourses?: string[];
      },
    ) {
      return request<{
        user: { id: string; name: string; email: string };
        access: unknown;
        accesses?: unknown[];
        assignedGroups?: string[];
        created: boolean;
      }>(`/api/workspaces/${workspaceId}/admin/people`, { method: "POST", body });
    },
    resetPersonPassword(workspaceId: string, userId: string, newPassword: string) {
      return request<{ ok: boolean }>(
        `/api/workspaces/${workspaceId}/admin/people/${userId}/password`,
        { method: "PATCH", body: { newPassword } },
      );
    },
    updateMember(
      workspaceId: string,
      body: {
        userId: string;
        workspaceId: string;
        workspaceIds?: string[];
        workspaceRole?: WorkspaceRole;
        teachingCourses?: string[];
      },
    ) {
      return request<{
        access: unknown;
        assignedWorkspaceIds?: string[];
        assignedGroups?: string[];
      }>(`/api/workspaces/${workspaceId}/admin/members`, {
        method: "PATCH",
        body,
      });
    },
    removeMember(workspaceId: string, userId: string, memberWorkspaceId: string) {
      const q = new URLSearchParams({ userId, workspaceId: memberWorkspaceId });
      return request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/admin/members?${q}`, {
        method: "DELETE",
      });
    },
    deleteParentLink(workspaceId: string, relationId: string) {
      return request<{ ok: boolean }>(
        `/api/workspaces/${workspaceId}/admin/parents/${relationId}`,
        {
          method: "DELETE",
        },
      );
    },
    attendanceGrades(workspaceId: string) {
      return request<AdminAttendanceGradeTree>(
        `/api/workspaces/${workspaceId}/admin/attendance/grades`,
      );
    },
    attendanceWeekly(workspaceId: string, groupId: string, weekStart?: string) {
      const q = new URLSearchParams({ groupId });
      if (weekStart) q.set("weekStart", weekStart);
      return request<AdminWeeklyAttendance>(
        `/api/workspaces/${workspaceId}/admin/attendance/weekly?${q}`,
      );
    },
    examsGrouped(workspaceId: string) {
      return request<{ groups: AdminExamGroupBlock[] }>(
        `/api/workspaces/${workspaceId}/admin/exams/grouped`,
      );
    },
    createExam(workspaceId: string, body: Record<string, unknown>) {
      return request<{ exam: unknown }>(`/api/workspaces/${workspaceId}/admin/exams`, {
        method: "POST",
        body,
      });
    },
    updateExam(
      workspaceId: string,
      examId: string,
      body: {
        coefficient?: number;
        title?: string;
        subject?: string;
        examType?: string;
        scheduledAt?: string;
        durationMinutes?: number;
        room?: string;
        maxGrade?: number;
        teacherUserId?: string;
        groupId?: string;
      },
    ) {
      return request<{ exam: unknown }>(`/api/workspaces/${workspaceId}/admin/exams/${examId}`, {
        method: "PATCH",
        body,
      });
    },
    deleteExam(workspaceId: string, examId: string) {
      return request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/admin/exams/${examId}`, {
        method: "DELETE",
      });
    },
    requests(workspaceId: string, status?: string) {
      const qs = status ? `?status=${encodeURIComponent(status)}` : "";
      return request<{
        requests: EducationRequestRow[];
        counts: { pending: number; under_review: number };
      }>(`/api/workspaces/${workspaceId}/admin/requests${qs}`);
    },
    reviewRequest(
      workspaceId: string,
      id: string,
      body: { status: string; reviewerNote?: string },
    ) {
      return request<{ request: EducationRequestRow }>(
        `/api/workspaces/${workspaceId}/admin/requests/${id}`,
        { method: "PATCH", body },
      );
    },
    timetable(workspaceId: string, groupId: string) {
      const q = new URLSearchParams({ groupId });
      return request<{ groupId: string; groupName: string; schedule: ScheduleSlot[] }>(
        `/api/workspaces/${workspaceId}/admin/timetable?${q}`,
      );
    },
    updateSchedule(workspaceId: string, groupId: string, schedule: ScheduleSlot[]) {
      return request<{ groupId: string; schedule: ScheduleSlot[] }>(
        `/api/workspaces/${workspaceId}/admin/groups/${groupId}/schedule`,
        { method: "PATCH", body: { schedule } },
      );
    },
    teacherTimetable(workspaceId: string, teacherId: string) {
      const q = new URLSearchParams({ teacherId });
      return request<{
        teacherId: string;
        teacherName: string;
        teachingCourses: string[];
        schedule: ScheduleSlot[];
        accessWorkspaceId: string | null;
      }>(`/api/workspaces/${workspaceId}/admin/teacher-timetable?${q}`);
    },
    updateTeacherTimetable(workspaceId: string, teacherId: string, schedule: ScheduleSlot[]) {
      return request<{
        teacherId: string;
        teacherName: string;
        teachingCourses: string[];
        schedule: ScheduleSlot[];
        accessWorkspaceId: string | null;
      }>(`/api/workspaces/${workspaceId}/admin/teachers/${teacherId}/timetable`, {
        method: "PATCH",
        body: { schedule },
      });
    },
    updateGroup(
      workspaceId: string,
      groupId: string,
      body: { name?: string; description?: string; archived?: boolean },
    ) {
      return request<{ group: Workspace }>(
        `/api/workspaces/${workspaceId}/admin/groups/${groupId}`,
        {
          method: "PATCH",
          body,
        },
      );
    },
    deleteGroup(workspaceId: string, groupId: string) {
      return request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/admin/groups/${groupId}`, {
        method: "DELETE",
      });
    },
    transferStudent(
      workspaceId: string,
      body: { userId: string; fromWorkspaceId: string; toWorkspaceId: string },
    ) {
      return request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/admin/students/transfer`, {
        method: "POST",
        body,
      });
    },
    pendingGrades(workspaceId: string) {
      return request<{ grades: PendingGradeRow[] }>(
        `/api/workspaces/${workspaceId}/admin/grades/pending`,
      );
    },
    validateGrade(
      workspaceId: string,
      gradeId: string,
      body: { action: "approve" | "reject"; validatorNote?: string },
    ) {
      return request<{ grade: unknown }>(
        `/api/workspaces/${workspaceId}/admin/grades/${gradeId}/validate`,
        { method: "PATCH", body },
      );
    },
    exportGradesExcel(workspaceId: string) {
      return downloadFile(
        `/api/workspaces/${workspaceId}/admin/grades/export`,
        `grades-${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
    },
    previewGradesImport(workspaceId: string, file: File) {
      const form = new FormData();
      form.append("file", file);
      return uploadFormData<{
        rows: ImportedGradePreviewRow[];
        summary: { total: number; valid: number; invalid: number };
      }>(`/api/workspaces/${workspaceId}/admin/grades/import/preview`, form);
    },
    applyGradesImport(workspaceId: string, rows: ImportedGradePreviewRow[]) {
      return request<{ saved: number; skipped: Array<{ rowNumber: number; errors: string[] }> }>(
        `/api/workspaces/${workspaceId}/admin/grades/import/apply`,
        { method: "POST", body: { rows } },
      );
    },
    updateParentLink(
      workspaceId: string,
      relationId: string,
      body: {
        relationship?: string;
        contactEmail?: string;
        contactPhone?: string;
        emergencyContact?: string;
        address?: string;
      },
    ) {
      return request<{ relation: unknown }>(
        `/api/workspaces/${workspaceId}/admin/parents/${relationId}`,
        { method: "PATCH", body },
      );
    },
  },

  customProductivity: {
    getHub(workspaceId: string) {
      return request<CustomProductivityHub>(`/api/workspaces/${workspaceId}/custom/hub`);
    },
    listProjects(workspaceId: string) {
      return request<{ projects: CustomProject[] }>(
        `/api/workspaces/${workspaceId}/custom/projects`,
      );
    },
    createProject(
      workspaceId: string,
      body: { name: string; description?: string; color?: string },
    ) {
      return request<{ project: CustomProject }>(`/api/workspaces/${workspaceId}/custom/projects`, {
        method: "POST",
        body,
      });
    },
    getBoard(workspaceId: string, projectId: string) {
      return request<CustomBoard>(
        `/api/workspaces/${workspaceId}/custom/projects/${projectId}/board`,
      );
    },
    createTask(workspaceId: string, body: Record<string, unknown>) {
      return request<{ task: CustomTask }>(`/api/workspaces/${workspaceId}/custom/tasks`, {
        method: "POST",
        body,
      });
    },
    updateTask(workspaceId: string, taskId: string, body: Record<string, unknown>) {
      return request<{ task: CustomTask }>(
        `/api/workspaces/${workspaceId}/custom/tasks/${taskId}`,
        {
          method: "PATCH",
          body,
        },
      );
    },
    moveTask(
      workspaceId: string,
      taskId: string,
      body: { listId?: string; order?: number; status?: string },
    ) {
      return request<{ task: CustomTask }>(
        `/api/workspaces/${workspaceId}/custom/tasks/${taskId}/move`,
        { method: "PATCH", body },
      );
    },
    listTasks(
      workspaceId: string,
      params?: { projectId?: string; status?: string; mine?: "personal" | "assigned" },
    ) {
      const q = new URLSearchParams();
      if (params?.projectId) q.set("projectId", params.projectId);
      if (params?.status) q.set("status", params.status);
      if (params?.mine) q.set("mine", params.mine);
      const qs = q.toString() ? `?${q}` : "";
      return request<{ tasks: CustomTask[] }>(`/api/workspaces/${workspaceId}/custom/tasks${qs}`);
    },
    listCalendar(workspaceId: string, params?: { from?: string; to?: string; mine?: boolean }) {
      const q = new URLSearchParams();
      if (params?.from) q.set("from", params.from);
      if (params?.to) q.set("to", params.to);
      if (params?.mine) q.set("mine", "1");
      const qs = q.toString() ? `?${q}` : "";
      return request<{ events: CustomCalendarEvent[] }>(
        `/api/workspaces/${workspaceId}/custom/calendar${qs}`,
      );
    },
    createCalendarEvent(workspaceId: string, body: Record<string, unknown>) {
      return request<{ event: CustomCalendarEvent }>(
        `/api/workspaces/${workspaceId}/custom/calendar`,
        {
          method: "POST",
          body,
        },
      );
    },
    listNotifications(workspaceId: string) {
      return request<{ notifications: CustomNotification[]; unreadCount: number }>(
        `/api/workspaces/${workspaceId}/custom/notifications`,
      );
    },
    markAllNotificationsRead(workspaceId: string) {
      return request<{ ok: boolean }>(
        `/api/workspaces/${workspaceId}/custom/notifications/read-all`,
        {
          method: "POST",
        },
      );
    },
    listDocuments(workspaceId: string) {
      return request<{ documents: CustomDocument[] }>(
        `/api/workspaces/${workspaceId}/custom/documents`,
      );
    },
    createDocument(workspaceId: string, body: Record<string, unknown>) {
      return request<{ document: CustomDocument }>(
        `/api/workspaces/${workspaceId}/custom/documents`,
        {
          method: "POST",
          body,
        },
      );
    },
    uploadDocument(workspaceId: string, file: File, meta?: { name?: string; projectId?: string }) {
      const form = new FormData();
      form.append("file", file);
      if (meta?.name) form.append("name", meta.name);
      if (meta?.projectId) form.append("projectId", meta.projectId);
      return uploadFormData<{ document: CustomDocument }>(
        `/api/workspaces/${workspaceId}/custom/documents/upload`,
        form,
      );
    },
    getProjectDetail(workspaceId: string, projectId: string) {
      return request<CustomProjectDetail>(
        `/api/workspaces/${workspaceId}/custom/projects/${projectId}/detail`,
      );
    },
    listDailyLogs(
      workspaceId: string,
      params?: { userId?: string; projectId?: string; from?: string; to?: string },
    ) {
      const q = new URLSearchParams();
      if (params?.userId) q.set("userId", params.userId);
      if (params?.projectId) q.set("projectId", params.projectId);
      if (params?.from) q.set("from", params.from);
      if (params?.to) q.set("to", params.to);
      const qs = q.toString() ? `?${q}` : "";
      return request<{ logs: CustomDailyLog[] }>(
        `/api/workspaces/${workspaceId}/custom/daily-logs${qs}`,
      );
    },
    createDailyLog(workspaceId: string, body: Record<string, unknown>) {
      return request<{ log: CustomDailyLog }>(`/api/workspaces/${workspaceId}/custom/daily-logs`, {
        method: "POST",
        body,
      });
    },
    updateDailyLog(workspaceId: string, logId: string, body: Record<string, unknown>) {
      return request<{ log: CustomDailyLog }>(
        `/api/workspaces/${workspaceId}/custom/daily-logs/${logId}`,
        { method: "PATCH", body },
      );
    },
    listResources(workspaceId: string, params?: { projectId?: string; type?: string }) {
      const q = new URLSearchParams();
      if (params?.projectId) q.set("projectId", params.projectId);
      if (params?.type) q.set("type", params.type);
      const qs = q.toString() ? `?${q}` : "";
      return request<{ resources: CustomResourceLink[] }>(
        `/api/workspaces/${workspaceId}/custom/resources${qs}`,
      );
    },
    createResource(workspaceId: string, body: Record<string, unknown>) {
      return request<{ resource: CustomResourceLink }>(
        `/api/workspaces/${workspaceId}/custom/resources`,
        { method: "POST", body },
      );
    },
    listApprovals(workspaceId: string, status?: string) {
      const q = status ? `?status=${encodeURIComponent(status)}` : "";
      return request<{ approvals: CustomApproval[] }>(
        `/api/workspaces/${workspaceId}/custom/approvals${q}`,
      );
    },
    reviewApproval(
      workspaceId: string,
      approvalId: string,
      body: { status: string; reviewComment?: string },
    ) {
      return request<{ approval: CustomApproval }>(
        `/api/workspaces/${workspaceId}/custom/approvals/${approvalId}`,
        { method: "PATCH", body },
      );
    },
    listComments(workspaceId: string, entityType: string, entityId: string) {
      const q = new URLSearchParams({ entityType, entityId });
      return request<{ comments: CustomComment[] }>(
        `/api/workspaces/${workspaceId}/custom/comments?${q}`,
      );
    },
    addComment(workspaceId: string, body: { entityType: string; entityId: string; body: string }) {
      return request<{ comment: CustomComment }>(`/api/workspaces/${workspaceId}/custom/comments`, {
        method: "POST",
        body,
      });
    },
    listActivity(workspaceId: string, limit?: number) {
      const q = limit ? `?limit=${limit}` : "";
      return request<{ activities: CustomActivityLog[] }>(
        `/api/workspaces/${workspaceId}/custom/activity${q}`,
      );
    },
    getAnalytics(workspaceId: string) {
      return request<{ analytics: CustomAnalyticsData }>(
        `/api/workspaces/${workspaceId}/custom/analytics`,
      );
    },
    getMemberCalendar(
      workspaceId: string,
      userId: string,
      params?: { from?: string; to?: string },
    ) {
      const q = new URLSearchParams();
      if (params?.from) q.set("from", params.from);
      if (params?.to) q.set("to", params.to);
      const qs = q.toString() ? `?${q}` : "";
      return request<{
        from: string;
        to: string;
        events: CustomCalendarEvent[];
        logs: CustomDailyLog[];
        summary: { logCount: number; eventCount: number; minutesLogged: number };
      }>(`/api/workspaces/${workspaceId}/custom/members/${userId}/calendar${qs}`);
    },
    listWidgets(workspaceId: string) {
      return request<{ widgets: CustomWidget[] }>(`/api/workspaces/${workspaceId}/custom/widgets`);
    },
    saveWidgets(workspaceId: string, widgets: CustomWidget[]) {
      return request<{ widgets: CustomWidget[] }>(`/api/workspaces/${workspaceId}/custom/widgets`, {
        method: "PUT",
        body: { widgets },
      });
    },
    addWidget(workspaceId: string, body: Record<string, unknown>) {
      return request<{ widget: CustomWidget }>(`/api/workspaces/${workspaceId}/custom/widgets`, {
        method: "POST",
        body,
      });
    },
  },

  health() {
    return request<{ ok: boolean }>("/api/health", { anonymous: true });
  },

  roadmap: {
    list(workspaceId: string, params?: { projectId?: string }) {
      const q = params?.projectId ? `?projectId=${params.projectId}` : "";
      return request<{ roadmaps: WorkspaceRoadmap[] }>(
        `/api/workspaces/${workspaceId}/roadmap${q}`,
      );
    },
    create(workspaceId: string, body: { title: string; description?: string; projectId?: string }) {
      return request<{ roadmap: WorkspaceRoadmap }>(`/api/workspaces/${workspaceId}/roadmap`, {
        method: "POST",
        body,
      });
    },
    update(
      workspaceId: string,
      roadmapId: string,
      body: { title?: string; description?: string; projectId?: string | null },
    ) {
      return request<{ roadmap: WorkspaceRoadmap }>(
        `/api/workspaces/${workspaceId}/roadmap/${roadmapId}`,
        { method: "PATCH", body },
      );
    },
    remove(workspaceId: string, roadmapId: string) {
      return request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/roadmap/${roadmapId}`, {
        method: "DELETE",
      });
    },
    addPhase(workspaceId: string, roadmapId: string, body: Record<string, unknown>) {
      return request<{ roadmap: WorkspaceRoadmap }>(
        `/api/workspaces/${workspaceId}/roadmap/${roadmapId}/phases`,
        { method: "POST", body },
      );
    },
    updatePhase(
      workspaceId: string,
      roadmapId: string,
      phaseId: string,
      body: Record<string, unknown>,
    ) {
      return request<{ roadmap: WorkspaceRoadmap }>(
        `/api/workspaces/${workspaceId}/roadmap/${roadmapId}/phases/${phaseId}`,
        { method: "PATCH", body },
      );
    },
    deletePhase(workspaceId: string, roadmapId: string, phaseId: string) {
      return request<{ roadmap: WorkspaceRoadmap }>(
        `/api/workspaces/${workspaceId}/roadmap/${roadmapId}/phases/${phaseId}`,
        { method: "DELETE" },
      );
    },
    addItem(
      workspaceId: string,
      roadmapId: string,
      phaseId: string,
      body: Record<string, unknown>,
    ) {
      return request<{ roadmap: WorkspaceRoadmap }>(
        `/api/workspaces/${workspaceId}/roadmap/${roadmapId}/phases/${phaseId}/items`,
        { method: "POST", body },
      );
    },
    updateItem(
      workspaceId: string,
      roadmapId: string,
      phaseId: string,
      itemId: string,
      body: Record<string, unknown>,
    ) {
      return request<{ roadmap: WorkspaceRoadmap }>(
        `/api/workspaces/${workspaceId}/roadmap/${roadmapId}/phases/${phaseId}/items/${itemId}`,
        { method: "PATCH", body },
      );
    },
    deleteItem(workspaceId: string, roadmapId: string, phaseId: string, itemId: string) {
      return request<{ roadmap: WorkspaceRoadmap }>(
        `/api/workspaces/${workspaceId}/roadmap/${roadmapId}/phases/${phaseId}/items/${itemId}`,
        { method: "DELETE" },
      );
    },
    addComment(workspaceId: string, roadmapId: string, itemId: string, message: string) {
      return request<{ roadmap: WorkspaceRoadmap }>(
        `/api/workspaces/${workspaceId}/roadmap/${roadmapId}/items/${itemId}/comments`,
        { method: "POST", body: { message } },
      );
    },
  },

  startup: {
    getHub(workspaceId: string) {
      return request<StartupHub>(`/api/workspaces/${workspaceId}/startup/hub`);
    },
    listProjects(workspaceId: string, params?: { archived?: string }) {
      const q = params?.archived ? `?archived=${params.archived}` : "";
      return request<{ projects: StartupProject[] }>(
        `/api/workspaces/${workspaceId}/startup/projects${q}`,
      );
    },
    createProject(workspaceId: string, body: Record<string, unknown>) {
      return request<{ project: StartupProject }>(
        `/api/workspaces/${workspaceId}/startup/projects`,
        { method: "POST", body },
      );
    },
    updateProject(workspaceId: string, projectId: string, body: Record<string, unknown>) {
      return request<{ project: StartupProject }>(
        `/api/workspaces/${workspaceId}/startup/projects/${projectId}`,
        { method: "PATCH", body },
      );
    },
    deleteProject(workspaceId: string, projectId: string, hard = false) {
      const q = hard ? "?hard=true" : "";
      return request<{ deleted?: boolean; project?: StartupProject }>(
        `/api/workspaces/${workspaceId}/startup/projects/${projectId}${q}`,
        { method: "DELETE" },
      );
    },
    listTeams(workspaceId: string) {
      return request<{ teams: StartupTeam[] }>(`/api/workspaces/${workspaceId}/startup/teams`);
    },
    createTeam(workspaceId: string, body: Record<string, unknown>) {
      return request<{ team: StartupTeam }>(`/api/workspaces/${workspaceId}/startup/teams`, {
        method: "POST",
        body,
      });
    },
    updateTeam(workspaceId: string, teamId: string, body: Record<string, unknown>) {
      return request<{ team: StartupTeam }>(
        `/api/workspaces/${workspaceId}/startup/teams/${teamId}`,
        { method: "PATCH", body },
      );
    },
    deleteTeam(workspaceId: string, teamId: string) {
      return request<{ deleted: boolean }>(
        `/api/workspaces/${workspaceId}/startup/teams/${teamId}`,
        { method: "DELETE" },
      );
    },
    assignProjectToTeam(workspaceId: string, teamId: string, projectId: string) {
      return request<{ team: StartupTeam; project: StartupProject }>(
        `/api/workspaces/${workspaceId}/startup/teams/${teamId}/assign-project`,
        { method: "POST", body: { projectId } },
      );
    },
    ensureProjectConversation(workspaceId: string, projectId: string) {
      return request<{ conversation: { id: string; name?: string; linkedStartupProjectId?: string } }>(
        `/api/workspaces/${workspaceId}/startup/projects/${projectId}/conversation`,
        { method: "POST", body: {} },
      );
    },
    generateProjectReport(workspaceId: string, projectId: string) {
      return request<{ report: StartupProjectReport }>(
        `/api/workspaces/${workspaceId}/startup/projects/${projectId}/reports`,
        { method: "POST", body: {} },
      );
    },
    listSprints(workspaceId: string, projectId?: string) {
      const q = projectId ? `?projectId=${projectId}` : "";
      return request<{ sprints: StartupSprint[] }>(
        `/api/workspaces/${workspaceId}/startup/sprints${q}`,
      );
    },
    createSprint(workspaceId: string, body: Record<string, unknown>) {
      return request<{ sprint: StartupSprint }>(`/api/workspaces/${workspaceId}/startup/sprints`, {
        method: "POST",
        body,
      });
    },
    updateSprint(workspaceId: string, sprintId: string, body: Record<string, unknown>) {
      return request<{ sprint: StartupSprint }>(
        `/api/workspaces/${workspaceId}/startup/sprints/${sprintId}`,
        { method: "PATCH", body },
      );
    },
    listTasks(workspaceId: string, params?: Record<string, string>) {
      const q = params ? `?${new URLSearchParams(params).toString()}` : "";
      return request<{ tasks: StartupTask[] }>(`/api/workspaces/${workspaceId}/startup/tasks${q}`);
    },
    createTask(workspaceId: string, body: Record<string, unknown>) {
      return request<{ task: StartupTask }>(`/api/workspaces/${workspaceId}/startup/tasks`, {
        method: "POST",
        body,
      });
    },
    updateTask(workspaceId: string, taskId: string, body: Record<string, unknown>) {
      return request<{ task: StartupTask }>(
        `/api/workspaces/${workspaceId}/startup/tasks/${taskId}`,
        { method: "PATCH", body },
      );
    },
    addTaskComment(workspaceId: string, taskId: string, body: { body: string }) {
      return request<{ task: StartupTask }>(
        `/api/workspaces/${workspaceId}/startup/tasks/${taskId}/comments`,
        { method: "POST", body },
      );
    },
    listBugs(workspaceId: string, projectId?: string) {
      const q = projectId ? `?projectId=${projectId}` : "";
      return request<{ bugs: StartupBug[] }>(`/api/workspaces/${workspaceId}/startup/bugs${q}`);
    },
    createBug(workspaceId: string, body: Record<string, unknown>) {
      return request<{ bug: StartupBug }>(`/api/workspaces/${workspaceId}/startup/bugs`, {
        method: "POST",
        body,
      });
    },
    updateBug(workspaceId: string, bugId: string, body: Record<string, unknown>) {
      return request<{ bug: StartupBug }>(`/api/workspaces/${workspaceId}/startup/bugs/${bugId}`, {
        method: "PATCH",
        body,
      });
    },
    listDeployments(workspaceId: string, projectId?: string) {
      const q = projectId ? `?projectId=${projectId}` : "";
      return request<{ deployments: StartupDeployment[] }>(
        `/api/workspaces/${workspaceId}/startup/deployments${q}`,
      );
    },
    createDeployment(workspaceId: string, body: Record<string, unknown>) {
      return request<{ deployment: StartupDeployment }>(
        `/api/workspaces/${workspaceId}/startup/deployments`,
        { method: "POST", body },
      );
    },
    listRoadmap(workspaceId: string, projectId?: string) {
      const q = projectId ? `?projectId=${projectId}` : "";
      return request<{ roadmap: StartupRoadmapItem[] }>(
        `/api/workspaces/${workspaceId}/startup/roadmap${q}`,
      );
    },
    createRoadmapItem(workspaceId: string, body: Record<string, unknown>) {
      return request<{ item: StartupRoadmapItem }>(
        `/api/workspaces/${workspaceId}/startup/roadmap`,
        { method: "POST", body },
      );
    },
    updateRoadmapItem(workspaceId: string, roadmapId: string, body: Record<string, unknown>) {
      return request<{ item: StartupRoadmapItem }>(
        `/api/workspaces/${workspaceId}/startup/roadmap/${roadmapId}`,
        { method: "PATCH", body },
      );
    },
    listKpis(workspaceId: string, projectId?: string) {
      const q = projectId ? `?projectId=${projectId}` : "";
      return request<{ kpis: StartupKpi[] }>(`/api/workspaces/${workspaceId}/startup/kpis${q}`);
    },
    createKpi(workspaceId: string, body: Record<string, unknown>) {
      return request<{ kpi: StartupKpi }>(`/api/workspaces/${workspaceId}/startup/kpis`, {
        method: "POST",
        body,
      });
    },
    updateKpi(workspaceId: string, kpiId: string, body: Record<string, unknown>) {
      return request<{ kpi: StartupKpi }>(`/api/workspaces/${workspaceId}/startup/kpis/${kpiId}`, {
        method: "PATCH",
        body,
      });
    },
    deleteKpi(workspaceId: string, kpiId: string) {
      return request<{ deleted: boolean }>(`/api/workspaces/${workspaceId}/startup/kpis/${kpiId}`, {
        method: "DELETE",
      });
    },
    listDailyLogs(workspaceId: string, params?: { mine?: string; userId?: string }) {
      const q = params
        ? `?${new URLSearchParams(params as Record<string, string>).toString()}`
        : "";
      return request<{ dailyLogs: StartupDailyLog[] }>(
        `/api/workspaces/${workspaceId}/startup/daily-logs${q}`,
      );
    },
    upsertDailyLog(workspaceId: string, body: Record<string, unknown>) {
      return request<{ dailyLog: StartupDailyLog }>(
        `/api/workspaces/${workspaceId}/startup/daily-logs`,
        { method: "POST", body },
      );
    },
    listMeetings(workspaceId: string) {
      return request<{ meetings: StartupMeeting[] }>(
        `/api/workspaces/${workspaceId}/startup/meetings`,
      );
    },
    createMeeting(workspaceId: string, body: Record<string, unknown>) {
      return request<{ meeting: StartupMeeting }>(
        `/api/workspaces/${workspaceId}/startup/meetings`,
        { method: "POST", body },
      );
    },
    updateMeeting(workspaceId: string, meetingId: string, body: Record<string, unknown>) {
      return request<{ meeting: StartupMeeting }>(
        `/api/workspaces/${workspaceId}/startup/meetings/${meetingId}`,
        { method: "PATCH", body },
      );
    },
    listDocuments(workspaceId: string, params?: { docType?: string; projectId?: string }) {
      const search = new URLSearchParams();
      if (params?.docType) search.set("docType", params.docType);
      if (params?.projectId) search.set("projectId", params.projectId);
      const q = search.toString() ? `?${search.toString()}` : "";
      return request<{ documents: StartupDocument[] }>(
        `/api/workspaces/${workspaceId}/startup/documents${q}`,
      );
    },
    createDocument(workspaceId: string, body: Record<string, unknown>) {
      return request<{ document: StartupDocument }>(
        `/api/workspaces/${workspaceId}/startup/documents`,
        { method: "POST", body },
      );
    },
    uploadDocument(
      workspaceId: string,
      file: File,
      meta?: { title?: string; docType?: string; content?: string; projectId?: string },
    ) {
      const form = new FormData();
      form.append("file", file);
      if (meta?.title) form.append("title", meta.title);
      if (meta?.docType) form.append("docType", meta.docType);
      if (meta?.content) form.append("content", meta.content);
      if (meta?.projectId) form.append("projectId", meta.projectId);
      return uploadFormData<{ document: StartupDocument }>(
        `/api/workspaces/${workspaceId}/startup/documents/upload`,
        form,
      );
    },
    listNotifications(workspaceId: string) {
      return request<{ notifications: StartupNotification[] }>(
        `/api/workspaces/${workspaceId}/startup/notifications`,
      );
    },
    markNotificationsRead(workspaceId: string, ids?: string[]) {
      return request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/startup/notifications/read`, {
        method: "POST",
        body: { ids },
      });
    },
    listActivity(workspaceId: string) {
      return request<{ activity: StartupActivityItem[] }>(
        `/api/workspaces/${workspaceId}/startup/activity`,
      );
    },
    getAnalytics(workspaceId: string) {
      return request<{ analytics: StartupAnalytics }>(
        `/api/workspaces/${workspaceId}/startup/analytics`,
      );
    },
    generateInvestorReport(workspaceId: string) {
      return request<{ document: StartupDocument; content: string }>(
        `/api/workspaces/${workspaceId}/startup/reports/investor`,
        { method: "POST", body: {} },
      );
    },
    listPresence(workspaceId: string) {
      return request<{ presence: StartupPresenceEntry[] }>(
        `/api/workspaces/${workspaceId}/startup/presence`,
      );
    },
  },

  hr: {
    getHub(workspaceId: string) {
      return request<HrHub>(`/api/workspaces/${workspaceId}/hr/hub`);
    },
    getAnalytics(workspaceId: string) {
      return request<HrAnalytics>(`/api/workspaces/${workspaceId}/hr/analytics`);
    },
    listEmployees(
      workspaceId: string,
      params?: { status?: string; departmentId?: string; forEvaluation?: string },
    ) {
      const q = params ? `?${new URLSearchParams(params as Record<string, string>)}` : "";
      return request<{ employees: HrEmployee[] }>(
        `/api/workspaces/${workspaceId}/hr/employees${q}`,
      );
    },
    createEmployee(workspaceId: string, body: Record<string, unknown>) {
      return request<{ employee: HrEmployee }>(`/api/workspaces/${workspaceId}/hr/employees`, {
        method: "POST",
        body,
      });
    },
    provisionEmployee(
      workspaceId: string,
      body: {
        email: string;
        password: string;
        fullName?: string;
        position?: string;
        baseSalary?: number;
        monthlyBonus?: number;
        monthlyDeductions?: number;
        currency?: string;
        workspaceRole?: WorkspaceRole;
        sendInvite?: boolean;
      },
    ) {
      return request<{
        mode: "added" | "invited";
        invited: boolean;
        employee: HrEmployee | null;
        passwordSet?: boolean;
        accountCreated?: boolean;
        acceptUrl?: string | null;
        emailSent?: boolean;
        emailError?: string;
      }>(`/api/workspaces/${workspaceId}/hr/employees/provision`, {
        method: "POST",
        body,
      });
    },
    updateEmployee(workspaceId: string, employeeId: string, body: Record<string, unknown>) {
      return request<{ employee: HrEmployee }>(
        `/api/workspaces/${workspaceId}/hr/employees/${employeeId}`,
        { method: "PATCH", body },
      );
    },
    deleteEmployee(workspaceId: string, employeeId: string) {
      return request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/hr/employees/${employeeId}`, {
        method: "DELETE",
      });
    },
    getProfile(workspaceId: string) {
      return request<{ employee: HrEmployee }>(`/api/workspaces/${workspaceId}/hr/profile`);
    },
    updateProfile(workspaceId: string, body: Record<string, unknown>) {
      return request<{ employee: HrEmployee }>(`/api/workspaces/${workspaceId}/hr/profile`, {
        method: "PATCH",
        body,
      });
    },
    listAttendance(workspaceId: string, params?: Record<string, string>) {
      const q = params ? `?${new URLSearchParams(params)}` : "";
      return request<{ attendance: HrAttendance[] }>(
        `/api/workspaces/${workspaceId}/hr/attendance${q}`,
      );
    },
    clockIn(workspaceId: string) {
      return request<{ attendance: HrAttendance }>(
        `/api/workspaces/${workspaceId}/hr/attendance/clock-in`,
        { method: "POST", body: {} },
      );
    },
    clockOut(workspaceId: string) {
      return request<{ attendance: HrAttendance }>(
        `/api/workspaces/${workspaceId}/hr/attendance/clock-out`,
        { method: "POST", body: {} },
      );
    },
    listLeaves(workspaceId: string, params?: { status?: string }) {
      const q = params?.status ? `?status=${params.status}` : "";
      return request<{ leaves: HrLeaveRequest[] }>(`/api/workspaces/${workspaceId}/hr/leaves${q}`);
    },
    requestLeave(workspaceId: string, body: Record<string, unknown>) {
      return request<{ leave: HrLeaveRequest }>(`/api/workspaces/${workspaceId}/hr/leaves`, {
        method: "POST",
        body,
      });
    },
    approveLeave(workspaceId: string, leaveId: string, body?: { hrComment?: string }) {
      return request<{ leave: HrLeaveRequest }>(
        `/api/workspaces/${workspaceId}/hr/leaves/${leaveId}/approve`,
        { method: "POST", body: body ?? {} },
      );
    },
    rejectLeave(workspaceId: string, leaveId: string, body?: { hrComment?: string }) {
      return request<{ leave: HrLeaveRequest }>(
        `/api/workspaces/${workspaceId}/hr/leaves/${leaveId}/reject`,
        { method: "POST", body: body ?? {} },
      );
    },
    cancelLeave(workspaceId: string, leaveId: string) {
      return request<{ leave: HrLeaveRequest }>(
        `/api/workspaces/${workspaceId}/hr/leaves/${leaveId}/cancel`,
        { method: "POST", body: {} },
      );
    },
    listPayroll(workspaceId: string) {
      return request<{ payroll: HrPayroll[] }>(`/api/workspaces/${workspaceId}/hr/payroll`);
    },
    generatePayroll(
      workspaceId: string,
      body?: { period?: string; month?: number; year?: number },
    ) {
      return request<{ payroll: HrPayroll }>(`/api/workspaces/${workspaceId}/hr/payroll/generate`, {
        method: "POST",
        body: body ?? {},
      });
    },
    markPayrollPaid(
      workspaceId: string,
      payrollId: string,
      body: { lineId?: string; employeeId?: string },
    ) {
      return request<{ payroll: HrPayroll }>(
        `/api/workspaces/${workspaceId}/hr/payroll/${payrollId}/mark-paid`,
        { method: "POST", body },
      );
    },
    search(workspaceId: string, q: string) {
      const params = new URLSearchParams({ q });
      return request<{
        results: Array<{
          kind: string;
          id: string;
          title: string;
          subtitle?: string;
          href: string;
        }>;
      }>(`/api/workspaces/${workspaceId}/hr/search?${params}`);
    },
    getEmployeeHistory(workspaceId: string, employeeId: string) {
      return request<{ employee: HrEmployee; auditEvents: unknown[]; archives: unknown[] }>(
        `/api/workspaces/${workspaceId}/hr/employees/${employeeId}/history`,
      );
    },
    listDocuments(workspaceId: string, params?: { employeeId?: string }) {
      const q = params?.employeeId ? `?employeeId=${params.employeeId}` : "";
      return request<{ documents: HrDocument[] }>(
        `/api/workspaces/${workspaceId}/hr/documents${q}`,
      );
    },
    uploadDocument(
      workspaceId: string,
      file: File,
      meta?: {
        title?: string;
        docType?: string;
        userId?: string;
        employeeId?: string;
        destinationType?: "employee" | "employees" | "department" | "company";
        userIds?: string[];
        departmentId?: string;
      },
    ) {
      const form = new FormData();
      form.append("file", file);
      if (meta?.title) form.append("title", meta.title);
      if (meta?.docType) form.append("docType", meta.docType);
      if (meta?.userId) form.append("userId", meta.userId);
      if (meta?.employeeId) form.append("employeeId", meta.employeeId);
      if (meta?.destinationType) form.append("destinationType", meta.destinationType);
      if (meta?.departmentId) form.append("departmentId", meta.departmentId);
      if (meta?.userIds?.length) {
        for (const id of meta.userIds) form.append("userIds[]", id);
      }
      return uploadFormData<{ document: HrDocument } | { documents: HrDocument[]; count: number }>(
        `/api/workspaces/${workspaceId}/hr/documents/upload`,
        form,
      );
    },
    listRecruitment(workspaceId: string) {
      return request<{ recruitments: HrRecruitment[] }>(
        `/api/workspaces/${workspaceId}/hr/recruitment`,
      );
    },
    createRecruitment(workspaceId: string, body: Record<string, unknown>) {
      return request<{ recruitment: HrRecruitment }>(
        `/api/workspaces/${workspaceId}/hr/recruitment`,
        { method: "POST", body },
      );
    },
    updateRecruitment(workspaceId: string, recruitmentId: string, body: Record<string, unknown>) {
      return request<{ recruitment: HrRecruitment }>(
        `/api/workspaces/${workspaceId}/hr/recruitment/${recruitmentId}`,
        { method: "PATCH", body },
      );
    },
    deleteRecruitment(workspaceId: string, recruitmentId: string) {
      return request<{ ok: boolean }>(
        `/api/workspaces/${workspaceId}/hr/recruitment/${recruitmentId}`,
        { method: "DELETE" },
      );
    },
    listCandidates(workspaceId: string, recruitmentId?: string) {
      const q = recruitmentId ? `?recruitmentId=${recruitmentId}` : "";
      return request<{ candidates: HrCandidate[] }>(
        `/api/workspaces/${workspaceId}/hr/candidates${q}`,
      );
    },
    createCandidate(workspaceId: string, body: Record<string, unknown>) {
      return request<{ candidate: HrCandidate }>(`/api/workspaces/${workspaceId}/hr/candidates`, {
        method: "POST",
        body,
      });
    },
    updateCandidate(workspaceId: string, candidateId: string, body: Record<string, unknown>) {
      return request<{ candidate: HrCandidate }>(
        `/api/workspaces/${workspaceId}/hr/candidates/${candidateId}`,
        { method: "PATCH", body },
      );
    },
    listRequests(workspaceId: string, params?: { status?: string }) {
      const q = params?.status ? `?status=${params.status}` : "";
      return request<{ requests: HrRequest[] }>(`/api/workspaces/${workspaceId}/hr/requests${q}`);
    },
    createRequest(workspaceId: string, body: Record<string, unknown>) {
      return request<{ request: HrRequest }>(`/api/workspaces/${workspaceId}/hr/requests`, {
        method: "POST",
        body,
      });
    },
    reviewRequest(workspaceId: string, requestId: string, body: Record<string, unknown>) {
      return request<{ request: HrRequest }>(
        `/api/workspaces/${workspaceId}/hr/requests/${requestId}`,
        { method: "PATCH", body },
      );
    },
    listEvaluations(workspaceId: string, params?: { employeeId?: string }) {
      const q = params?.employeeId ? `?employeeId=${params.employeeId}` : "";
      return request<{ evaluations: HrEvaluation[] }>(
        `/api/workspaces/${workspaceId}/hr/evaluations${q}`,
      );
    },
    createEvaluation(workspaceId: string, body: Record<string, unknown>) {
      return request<{ evaluation: HrEvaluation }>(
        `/api/workspaces/${workspaceId}/hr/evaluations`,
        { method: "POST", body },
      );
    },
    listTasks(workspaceId: string) {
      return request<{ tasks: HrTask[] }>(`/api/workspaces/${workspaceId}/hr/tasks`);
    },
    createTask(workspaceId: string, body: Record<string, unknown>) {
      return request<{ task: HrTask }>(`/api/workspaces/${workspaceId}/hr/tasks`, {
        method: "POST",
        body,
      });
    },
    updateTask(workspaceId: string, taskId: string, body: Record<string, unknown>) {
      return request<{ task: HrTask }>(`/api/workspaces/${workspaceId}/hr/tasks/${taskId}`, {
        method: "PATCH",
        body,
      });
    },
    listAnnouncements(workspaceId: string) {
      return request<{ announcements: HrAnnouncement[] }>(
        `/api/workspaces/${workspaceId}/hr/announcements`,
      );
    },
    createAnnouncement(workspaceId: string, body: Record<string, unknown>) {
      return request<{ announcement: HrAnnouncement }>(
        `/api/workspaces/${workspaceId}/hr/announcements`,
        { method: "POST", body },
      );
    },
    listMeetings(workspaceId: string) {
      return request<{ meetings: HrMeeting[] }>(`/api/workspaces/${workspaceId}/hr/meetings`);
    },
    getMeeting(workspaceId: string, meetingId: string) {
      return request<{ meeting: HrMeeting }>(
        `/api/workspaces/${workspaceId}/hr/meetings/${meetingId}`,
      );
    },
    createMeeting(workspaceId: string, body: Record<string, unknown>) {
      return request<{ meeting: HrMeeting }>(`/api/workspaces/${workspaceId}/hr/meetings`, {
        method: "POST",
        body,
      });
    },
    listDepartments(workspaceId: string) {
      return request<{ departments: HrDepartment[] }>(
        `/api/workspaces/${workspaceId}/hr/departments`,
      );
    },
    createDepartment(workspaceId: string, body: Record<string, unknown>) {
      return request<{ department: HrDepartment }>(
        `/api/workspaces/${workspaceId}/hr/departments`,
        { method: "POST", body },
      );
    },
    listNotifications(workspaceId: string) {
      return request<{ notifications: HrNotification[] }>(
        `/api/workspaces/${workspaceId}/hr/notifications`,
      );
    },
    getNotificationDetail(workspaceId: string, notificationId: string) {
      return request<{ notification: HrNotification; detail: HrNotificationDetail }>(
        `/api/workspaces/${workspaceId}/hr/notifications/${notificationId}`,
      );
    },
    markNotificationsRead(workspaceId: string, ids?: string[]) {
      return request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/hr/notifications/read`, {
        method: "POST",
        body: { ids },
      });
    },
  },
};

export interface CustomProject {
  id: string;
  name: string;
  description?: string;
  color?: string;
}

export interface CustomList {
  id: string;
  name: string;
  statusGroup: "todo" | "in_progress" | "review" | "done";
  order: number;
}

export interface CustomTask {
  id: string;
  projectId: string;
  listId: string;
  title: string;
  description?: string;
  status: "todo" | "in_progress" | "review" | "done";
  priority: "low" | "medium" | "high" | "urgent";
  labels?: string[];
  dueDate?: string | null;
  assigneeIds?: string[];
  subtasks?: Array<{ id: string; title: string; done: boolean }>;
  order?: number;
}

export interface CustomBoard {
  project: CustomProject;
  lists: CustomList[];
  tasksByList: Record<string, CustomTask[]>;
}

export interface CustomCalendarEvent {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  eventType: string;
  description?: string;
  allDay?: boolean;
  priority?: string;
  status?: string;
  /** Derived from tasks (due) or projects (created); real DB rows use `calendar_event`. */
  calendarSource?: "calendar_event" | "task_due" | "task_created" | "project_created";
  projectId?: string;
  taskId?: string;
  projectName?: string;
}

export interface CustomNotification {
  id: string;
  type: string;
  title: string;
  body?: string;
  read?: boolean;
  createdAt: string;
}

export interface CustomDocument {
  id: string;
  name: string;
  kind?: string;
  mimeType?: string;
  sizeBytes?: number;
  url?: string;
  projectId?: string;
  currentVersion?: number;
  approvalStatus?: string;
  createdAt?: string;
}

export interface CustomDailyLog {
  id: string;
  userId: string;
  title: string;
  description?: string;
  projectId?: string;
  projectName?: string;
  relatedTaskId?: string;
  logDate: string;
  timeSpentMinutes?: number;
  completionPercentage?: number;
  blockers?: string;
  priority?: string;
  status?: string;
  links?: Array<{ title?: string; url?: string }>;
  notes?: string;
  approvalStatus?: string;
  createdAt?: string;
}

export interface CustomResourceLink {
  id: string;
  title: string;
  url: string;
  type?: string;
  projectId?: string;
  visibility?: string;
  tags?: string[];
  uploadedBy?: string;
  createdAt?: string;
}

export interface CustomApproval {
  id: string;
  entityType: string;
  entityId: string;
  status: string;
  requestedBy?: string;
  requestedByName?: string;
  reviewedBy?: string;
  reviewComment?: string;
  projectId?: string;
  projectName?: string;
  entityTitle?: string;
  entityDescription?: string;
  logDate?: string;
  timeSpentMinutes?: number;
  completionPercentage?: number;
  blockers?: string;
  notes?: string;
  links?: Array<{ title?: string; url?: string }>;
  entityStatus?: string;
  taskPriority?: string;
  dueDate?: string;
  eventType?: string;
  eventStartAt?: string;
  createdAt?: string;
}

export interface CustomComment {
  id: string;
  entityType: string;
  entityId: string;
  body: string;
  authorId: string;
  createdAt?: string;
}

export interface CustomActivityLog {
  id: string;
  type: string;
  title: string;
  body?: string;
  actorId?: string;
  actorName?: string;
  projectId?: string;
  createdAt?: string;
}

export interface CustomAnalyticsData {
  tasksTotal: number;
  tasksCompleted: number;
  tasksOverdue: number;
  tasksDelayed: number;
  completionRate: number;
  activeMembers: number;
  inactiveMembers: number;
  pendingApprovals: number;
  dailyLogsThisMonth: number;
  chartData: Array<{ label: string; value: number }>;
}

export interface CustomProjectDetail {
  project: CustomProject & { progress?: number };
  tasks: CustomTask[];
  documents: CustomDocument[];
  events: CustomCalendarEvent[];
  resources: CustomResourceLink[];
  pendingApprovals: CustomApproval[];
  comments: CustomComment[];
  activities: CustomActivityLog[];
}

export interface CustomWidget {
  id?: string;
  widgetType: string;
  title?: string;
  layout: { x: number; y: number; w: number; h: number };
}

export interface CustomProductivityHub {
  stats: {
    projectsCount: number;
    tasksTotal: number;
    tasksCompleted: number;
    tasksOverdue: number;
    tasksDueSoon: number;
    unreadNotifications: number;
    membersCount: number;
    completionRate: number;
  };
  projects: CustomProject[];
  upcomingEvents: CustomCalendarEvent[];
  recentTasks: CustomTask[];
  notifications: CustomNotification[];
  documents: CustomDocument[];
  widgets: CustomWidget[];
  members: Array<{ userId: string; name: string; email: string; workspaceRole: string }>;
  activities: Array<{
    type: string;
    title: string;
    at: string;
    body?: string;
    actorId?: string;
    actorName?: string;
  }>;
  chartData: Array<{ label: string; value: number }>;
  analytics?: CustomAnalyticsData;
}

/* -------------------- startup sector types -------------------- */

export interface StartupProjectMilestone {
  id?: string;
  title: string;
  description?: string;
  targetDate?: string;
  status?: string;
  progress?: number;
}

export interface StartupProjectLink {
  label?: string;
  url: string;
}

export interface StartupProject {
  id: string;
  title: string;
  description?: string;
  category?: string;
  productType?: string;
  projectType?: string;
  status?: string;
  priority?: string;
  roadmapStage?: string;
  completionPercentage?: number;
  releaseVersion?: string;
  estimatedBudget?: number;
  actualCost?: number;
  startDate?: string;
  releaseDate?: string;
  deadline?: string;
  archived?: boolean;
  teamId?: string;
  clientUserId?: string;
  clientName?: string;
  tags?: string[];
  assignedProductManager?: string;
  assignedDevelopers?: string[];
  productManager?: { id: string; name: string; email: string };
  milestones?: StartupProjectMilestone[];
  repositoryLinks?: StartupProjectLink[];
  deploymentLinks?: StartupProjectLink[];
}

export interface StartupTeam {
  id: string;
  name: string;
  description?: string;
  memberIds?: string[];
  projectIds?: string[];
  members?: Array<{ id: string; name: string; email: string }>;
}

export interface StartupProjectReport {
  generatedAt: string;
  project: StartupProject;
  team: StartupTeam | null;
  tasks: { total: number; done: number; items: StartupTask[] };
  sprints: { total: number; completed: number; items: StartupSprint[] };
  roadmap: { total: number; avgProgress: number; items: StartupRoadmapItem[] };
  kpis: StartupKpi[];
  bugs: { total: number; open: number; items: StartupBug[] };
  activity: StartupActivityItem[];
}

export interface StartupSprint {
  id: string;
  projectId: string;
  sprintName: string;
  startDate: string;
  endDate: string;
  sprintGoal?: string;
  sprintStatus?: string;
  velocity?: number;
  createdBy?: string;
  createdByName?: string;
  projectTitle?: string;
  burndownData?: Array<{ date: string; remainingPoints: number; completedPoints: number }>;
}

export interface StartupNotification {
  id: string;
  type: string;
  title: string;
  body?: string;
  linkKind?: string;
  linkId?: string;
  linkProjectId?: string;
  readAt?: string | null;
  createdAt?: string;
}

export interface StartupTaskComment {
  id?: string;
  body: string;
  createdAt?: string;
  authorId?: string;
  author?: { id: string; name: string; email?: string } | null;
}

export interface StartupTask {
  id: string;
  projectId: string;
  sprintId?: string;
  title: string;
  description?: string;
  taskType?: string;
  priority?: string;
  status: string;
  estimatedHours?: number;
  trackedHours?: number;
  dueDate?: string;
  assignedTo?: string;
  assignee?: { id: string; name: string; email: string } | null;
  comments?: StartupTaskComment[];
}

export interface StartupBug {
  id: string;
  projectId: string;
  title: string;
  severity?: string;
  environment?: string;
  status?: string;
  reproductionSteps?: string;
}

export interface StartupDeployment {
  id: string;
  projectId: string;
  environment?: string;
  deploymentVersion: string;
  deploymentStatus?: string;
  deploymentDate?: string;
  rollbackAvailable?: boolean;
}

export interface StartupRoadmapItem {
  id: string;
  projectId: string;
  milestone: string;
  description?: string;
  targetDate?: string;
  status?: string;
  progress?: number;
  approvedByFounder?: boolean;
}

export type RoadmapItemStatus = "not_started" | "in_progress" | "completed";
export type RoadmapPhaseStatus = RoadmapItemStatus;
export type RoadmapItemType = "milestone" | "task" | "feature";

export interface RoadmapComment {
  id: string;
  userId: string;
  userName?: string;
  message: string;
  createdAt?: string;
}

export interface RoadmapActivityEntry {
  id?: string;
  action: string;
  userId: string;
  timestamp: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface RoadmapItem {
  id: string;
  title: string;
  description?: string;
  type: RoadmapItemType;
  status: RoadmapItemStatus;
  assignedTo?: string | null;
  assignedToName?: string | null;
  createdBy?: string;
  createdByName?: string | null;
  dueDate?: string | null;
  startupTaskId?: string | null;
  startupTaskStatus?: string;
  startupTaskPriority?: string;
  startupTaskType?: string;
  comments?: RoadmapComment[];
  activityLog?: RoadmapActivityEntry[];
}

export interface RoadmapPhase {
  id: string;
  name: string;
  order: number;
  startDate?: string | null;
  endDate?: string | null;
  status: RoadmapPhaseStatus;
  items: RoadmapItem[];
}

export interface WorkspaceRoadmap {
  id: string;
  workspaceId?: string;
  projectId?: string | null;
  title: string;
  description?: string;
  phases: RoadmapPhase[];
  createdAt?: string;
  updatedAt?: string;
}

export interface StartupKpi {
  id: string;
  projectId?: string;
  metricName: string;
  metricValue: number;
  metricType?: string;
  generatedAt?: string;
  comparisonData?: Record<string, unknown>;
}

export interface StartupDailyLog {
  id: string;
  userId: string;
  logDate: string;
  completedWork?: string;
  blockers?: string;
  nextTasks?: string;
  workedHours?: number;
}

export interface StartupMeetingParticipant {
  id: string;
  name: string;
  email?: string;
}

export interface StartupMeeting {
  id: string;
  title: string;
  projectId?: string;
  teamId?: string;
  meetingType?: "online" | "physical";
  meetingLink?: string;
  scheduledAt?: string;
  endsAt?: string | null;
  durationMinutes?: number;
  location?: string;
  agenda?: string;
  decisions?: string;
  participants?: string[];
  participantNames?: string[];
  participantsDetail?: StartupMeetingParticipant[];
  createdBy?: string;
  createdByName?: string | null;
}

export interface StartupDocument {
  id: string;
  title: string;
  docType?: string;
  content?: string;
  fileUrl?: string;
  projectId?: string;
  investorVisible?: boolean;
  createdAt?: string;
}

export interface StartupActivityItem {
  id: string;
  type: string;
  title: string;
  body?: string;
  createdAt?: string;
}

export interface StartupPresenceEntry {
  id: string;
  userId: string;
  status: string;
  lastSeenAt: string;
  isActive?: boolean;
}

export interface StartupAnalytics {
  velocityAvg: number;
  tasksByStatus: Record<string, number>;
  bugsBySeverity: Record<string, number>;
  deploymentSuccessRate: number;
  projectCompletionAvg: number;
  releaseCount: number;
  kpiSeries?: StartupKpi[];
}

export interface HrEmployee {
  id: string;
  userId: string;
  fullName: string;
  email?: string;
  phone?: string;
  address?: string;
  position?: string;
  departmentId?: string;
  contractType?: string;
  baseSalary?: number;
  monthlyBonus?: number;
  monthlyDeductions?: number;
  currency?: string;
  paymentNotes?: string;
  hireDate?: string;
  status?: string;
  photoUrl?: string;
  leaveBalance?: { paidLeave?: number; sickLeave?: number };
  performanceScore?: number;
  dateOfBirth?: string;
}

export interface HrAttendance {
  id: string;
  date: string;
  clockIn?: string;
  clockOut?: string;
  status: string;
  lateMinutes?: number;
  overtimeMinutes?: number;
}

export interface HrLeaveRequest {
  id: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason?: string;
  status: string;
  hrComment?: string;
}

export interface HrPayroll {
  id: string;
  period: string;
  status: string;
  totalAmount?: number;
  lines?: Array<{
    id?: string;
    employeeId?: string;
    employeeName?: string;
    baseSalary?: number;
    bonus?: number;
    deductions?: number;
    overtime?: number;
    taxes?: number;
    netPay?: number;
    status?: string;
  }>;
}

export interface HrDocument {
  id: string;
  title: string;
  docType?: string;
  destinationType?: "employee" | "employees" | "department" | "company";
  fileUrl?: string;
  content?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface HrRecruitment {
  id: string;
  title: string;
  status?: string;
  location?: string;
  description?: string;
  publicApplicationUrl?: string;
}

export interface HrCandidate {
  id: string;
  fullName: string;
  stage: string;
  email?: string;
  phone?: string;
  recruitmentId?: string;
  resumeUrl?: string;
  coverLetter?: string;
  notes?: string;
  interviewAt?: string;
}

export interface HrRequest {
  id: string;
  requestType: string;
  title: string;
  status: string;
  priority?: string;
  description?: string;
  employeeName?: string;
  hrResponse?: string;
  createdAt?: string;
  reviewedAt?: string;
}

export interface HrEvaluation {
  id: string;
  employeeId?: string;
  employeeName?: string;
  period?: string;
  overallScore?: number;
  comments?: string;
  goals?: string;
  criteria?: Record<string, number>;
  evaluatedAt?: string;
}

export interface HrTask {
  id: string;
  title: string;
  status: string;
  taskType?: string;
  dueDate?: string;
}

export interface HrAnnouncement {
  id: string;
  title: string;
  body?: string;
  category?: string;
  publishedAt?: string;
}

export interface HrMeeting {
  id: string;
  title: string;
  scheduledAt: string;
  description?: string;
  location?: string;
  meetingType?: "online" | "physical";
  meetingLink?: string;
  meetingProvider?: "zoom" | "fallback";
  zoomMeetingId?: string;
  meetingPassword?: string;
  status?: "scheduled" | "completed" | "cancelled";
  attendeeUserIds?: string[];
  attendeeNames?: string[];
  durationMinutes?: number;
}

export interface HrDepartment {
  id: string;
  name: string;
  description?: string;
}

export interface HrNotification {
  id: string;
  type: string;
  title: string;
  body?: string;
  linkKind?: string;
  linkId?: string;
  readAt?: string | null;
  createdAt?: string;
}

export interface HrNotificationDetailField {
  label: string;
  value: string;
}

export interface HrNotificationDetailAction {
  label: string;
  href: string;
  external?: boolean;
}

export interface HrNotificationDetail {
  kind: string;
  fields: HrNotificationDetailField[];
  actions?: HrNotificationDetailAction[];
  body?: string;
}

export interface HrAnalytics {
  departmentCounts: Record<string, number>;
  attendanceByStatus: Record<string, number>;
  leaveByStatus: Record<string, number>;
  payrollTrend: Array<{ period: string; total: number; status: string }>;
  openPositions: number;
  recruitmentPipeline: Record<string, number>;
  avgPerformance: number;
}

export interface HrHub {
  persona: "hr_manager" | "employee";
  workspaceRole: string;
  overview: {
    totalEmployees: number;
    activeEmployees: number;
    presentToday: number;
    absentToday: number;
    onLeaveToday: number;
    pendingLeaveRequests: number;
    pendingRequests: number;
    payrollThisMonth: number;
    contractsExpiringSoon: number;
  };
  employees: HrEmployee[];
  departments: HrDepartment[];
  pendingLeaves: HrLeaveRequest[];
  pendingRequests: HrRequest[];
  notifications: HrNotification[];
  announcements: HrAnnouncement[];
  meetings: HrMeeting[];
  todayAttendance: HrAttendance[];
  myEmployee: HrEmployee | null;
  recentPayrollLine: Record<string, unknown> | null;
  tasks: HrTask[];
  birthdays: Array<{ id: string; fullName: string; dateOfBirth: string }>;
  analytics: HrAnalytics | null;
}

export interface StartupHub {
  persona: string;
  role: string;
  projects: StartupProject[];
  activeSprints: StartupSprint[];
  openBugs: StartupBug[];
  recentDeployments: StartupDeployment[];
  kpis: StartupKpi[];
  notifications: StartupNotification[];
  activity: StartupActivityItem[];
  members: Array<{
    id: string;
    workspaceRole: string;
    user: { id: string; name: string; email: string };
    presence?: StartupPresenceEntry;
  }>;
  presence: StartupPresenceEntry[];
  teams?: StartupTeam[];
  tasksDue: StartupTask[];
  roadmap: StartupRoadmapItem[];
  dailyLogs: StartupDailyLog[];
  funding: {
    estimatedBudget: number;
    actualCost: number;
    runwayKpis: StartupKpi[];
  };
  stats: {
    projectCount: number;
    activeSprintCount: number;
    openBugCount: number;
    criticalBugs: number;
  };
}

/* -------------------- student education types -------------------- */

export interface StudentEducationNotification {
  id: string;
  type: string;
  title: string;
  body?: string;
  linkView?: string;
  readAt?: string | null;
  read?: boolean;
  createdAt: string;
}

export type TimetableSessionType =
  | "cours"
  | "td"
  | "tp"
  | "exercise"
  | "quiz"
  | "exam"
  | "oral"
  | "workshop"
  | "meeting"
  | "event";

export interface StudentTimetableSlot {
  id: string;
  className?: string;
  source: string;
  day: string;
  startTime: string;
  endTime: string;
  subject: string;
  professorName?: string;
  room?: string;
  sessionType?: TimetableSessionType;
  courseType?: TimetableSessionType;
  sessionTypeLabel?: string;
  color?: string;
  title?: string;
  occursOn?: string | null;
  recurring?: boolean;
  description?: string;
  scheduledAt?: string;
  examId?: string;
  teacherUserId?: string;
  eventId?: string;
}

export type StudentDocumentCategory =
  | "course_materials"
  | "td_exercises"
  | "tp_resources"
  | "assignments"
  | "exam_resources"
  | "administrative";

export interface StudentDocumentCenter {
  documents: StudentEducationDocument[];
  recent: StudentEducationDocument[];
  subjects: string[];
  byCategory: Record<string, number>;
  categoryLabels: Record<string, string>;
}

export interface StudentEducationAnnouncement {
  id: string;
  title: string;
  content: string;
  pinned?: boolean;
  createdAt?: string;
  authorRole?: string;
}

export interface StudentEducationProfessor {
  id: string;
  name: string;
  email?: string;
  role: string;
  courses?: string[];
}

export interface StudentEducationHub {
  meta?: {
    classWorkspaceId?: string | null;
    className?: string | null;
    hasOfficialTimetable?: boolean;
    dataSource?: "live" | "empty";
  };
  stats: {
    pendingAssignments: number;
    upcomingExams: number;
    weightedAverage: number | null;
    gpa: number | null;
    attendanceRate: number | null;
    unreadNotifications: number;
  };
  timetable?: {
    className: string;
    slots: StudentTimetableSlot[];
    recurringCount?: number;
    todayClasses: StudentTimetableSlot[];
    upcomingSessions?: StudentTimetableSlot[];
    upcomingChanges?: StudentEducationNotification[];
    legend?: Array<{ sessionType: string; label: string; color: string }>;
  };
  documentCenter?: StudentDocumentCenter;
  announcements?: StudentEducationAnnouncement[];
  professors?: StudentEducationProfessor[];
  family?: {
    parents: Array<{ id: string; name: string; email?: string }>;
    parentCount: number;
  };
  assignments: StudentEducationAssignment[];
  exams: StudentEducationExam[];
  completedExams?: StudentEducationExam[];
  grades: StudentEducationGrade[];
  gradeSummary: StudentGradeSummary;
  recentGrades?: StudentEducationGrade[];
  events: StudentEducationEvent[];
  attendance: {
    records: StudentEducationAttendanceRecord[];
    summary: {
      rate: number;
      total: number;
      present: number;
      absences: number;
      late: number;
      excused: number;
    };
    byCourse: Array<{ course: string; present: number; total: number; rate: number }>;
  };
  documents: StudentEducationDocument[];
  notifications: StudentEducationNotification[];
  upcomingExams: StudentEducationExam[];
  upcomingEvents: StudentEducationEvent[];
  recentAssignments: StudentEducationAssignment[];
}

export interface StudentEducationAssignment {
  id: string;
  title: string;
  course: string;
  teacherName?: string;
  description?: string;
  deadline: string;
  submissionRequired: boolean;
  status: "pending" | "submitted" | "late" | "graded";
  grade?: string;
  maxGrade?: string;
  teacherComment?: string;
  attachments?: Array<{ name: string; mimeType?: string }>;
}

export interface StudentEducationExam {
  id: string;
  subject: string;
  title: string;
  examType: string;
  teacherName?: string;
  scheduledAt: string;
  durationMinutes: number;
  room?: string;
  status: string;
}

export interface StudentEducationGrade {
  id: string;
  subject: string;
  title: string;
  kind: string;
  grade: number;
  maxGrade: number;
  coefficient: number;
  teacherName?: string;
  comment?: string;
  term?: string;
  publishedAt?: string;
}

export interface StudentGradeSummary {
  weightedAverage: number | null;
  semesterAverage: number | null;
  yearlyAverage: number | null;
  gpa: number | null;
  bySubject: Array<{ subject: string; average: number; count: number }>;
}

export interface StudentEducationEvent {
  id: string;
  title: string;
  course?: string;
  teacherName?: string;
  eventType: string;
  priority: string;
  startAt: string;
  endAt: string;
  room?: string;
  description?: string;
}

export interface StudentEducationAttendanceRecord {
  id: string;
  date: string;
  course: string;
  status: "present" | "absent" | "late" | "excused";
  sessionTitle?: string;
  startTime?: string;
  endTime?: string;
  minutesLate?: number;
  note?: string;
}

export interface StudentEducationDocument {
  id: string;
  title: string;
  course: string;
  kind?: string;
  category?: StudentDocumentCategory;
  categoryLabel?: string;
  fileName?: string;
  fileType?: string;
  mimeType?: string;
  url?: string;
  dataUrl?: string;
  downloadUrl?: string | null;
  size?: number;
  uploadedBy?: string;
  uploadedByRole?: string;
  uploadedAt?: string;
  createdAt?: string;
  previewable?: boolean;
  description?: string;
  assignmentId?: string;
}

export type StudentCalendarEvent = {
  id: string;
  title: string;
  course?: string;
  teacherName?: string;
  eventType: "exam" | "assignment" | "class" | "meeting" | "presentation";
  priority: "low" | "medium" | "high";
  startAt: string;
  endAt: string;
  room?: string;
  description?: string;
};

export type StudentAssignment = {
  id: string;
  title: string;
  course: string;
  teacherName?: string;
  description?: string;
  deadline: string;
  submissionRequired: boolean;
  status: "pending" | "submitted" | "late" | "graded";
  grade?: string;
  maxGrade?: string;
  teacherComment?: string;
  attachments?: Array<{ name: string; url?: string; mimeType?: string }>;
};

export type AssignmentSubmission = {
  id: string;
  files: Array<{ name: string; mimeType?: string; size?: number; dataUrl?: string }>;
  note?: string;
  submittedAt: string;
  isLate: boolean;
};

export type StudentGrade = {
  id: string;
  subject: string;
  title: string;
  kind: string;
  grade: number;
  maxGrade: number;
  coefficient: number;
  teacherName?: string;
  comment?: string;
  term?: string;
  publishedAt?: string;
};

export type GradeSummary = {
  weightedAverage: number | null;
  semesterAverage: number | null;
  yearlyAverage: number | null;
  gpa: number | null;
  bySubject: Array<{ subject: string; average: number; count: number }>;
};

export type StudentExam = {
  id: string;
  subject: string;
  title: string;
  examType: string;
  teacherName?: string;
  scheduledAt: string;
  durationMinutes: number;
  room?: string;
  status: string;
};

export type AttendanceRecord = {
  id: string;
  date: string;
  course: string;
  status: "present" | "absent" | "late" | "excused";
  minutesLate?: number;
  note?: string;
};

export type EducationDocument = {
  id: string;
  title: string;
  course?: string;
  kind: string;
  mimeType?: string;
  uploadedBy?: string;
};

export type StudentNotification = {
  id: string;
  type: string;
  title: string;
  body?: string;
  linkView?: string;
  read?: boolean;
  readAt?: string | null;
  createdAt: string;
};

/* -------------------- teacher education types -------------------- */

export interface TeacherExamGradeRow {
  studentId: string;
  studentName: string;
  grade: number | null;
  maxGrade: number;
  coefficient: number;
  comment: string;
  gradeId: string | null;
}

export interface TeacherClassExam {
  id: string;
  title: string;
  subject: string;
  examType: string;
  scheduledAt: string;
  durationMinutes: number;
  room?: string;
  coefficient: number;
  maxGrade: number;
  status: string;
  gradeTable: TeacherExamGradeRow[];
}

export interface TeacherClassAssignment {
  id: string;
  title: string;
  course: string;
  description?: string;
  deadline: string;
  submissionRequired: boolean;
  published?: boolean;
  attachments?: Array<{ name: string; mimeType?: string }>;
}

export interface TeacherWorkspaceEvent {
  id: string;
  title: string;
  course?: string;
  room?: string;
  classGroup?: string;
  eventType: "exam" | "assignment" | "class" | "meeting" | "presentation";
  priority: string;
  startAt: string;
  endAt: string;
  description?: string;
}

export interface TeacherAnnouncement {
  id: string;
  title: string;
  content: string;
  pinned?: boolean;
  status?: "published" | "archived" | "draft";
  archivedAt?: string | null;
  audience?: string;
  audienceTargets?: Array<{ type: string; workspaceId?: string | null }>;
  createdAt: string;
  updatedAt?: string;
  attachments?: Array<{ name: string; url?: string }>;
}

export interface TeacherStudentRow {
  id: string;
  name: string;
  email: string;
  status: "online" | "offline";
  weightedAverage?: number | null;
  attendanceRate?: number | null;
  pendingAssignments?: number;
}

export interface TeacherSubmissionRow {
  studentId: string;
  studentName: string;
  status: string;
  submittedAt: string | null;
  assignmentId: string;
  grade?: string;
  maxGrade?: string;
  teacherComment?: string;
  late?: boolean;
}

export interface ParentChildLink {
  id: string;
  studentId?: string;
  name: string;
  email: string;
  relationship?: string;
}

export interface ParentTeacherContact {
  id: string;
  name: string;
  email: string;
}

export interface ParentNotification {
  id: string;
  type: string;
  title: string;
  body?: string;
  linkView?: string;
  readAt?: string | null;
  read?: boolean;
  createdAt: string;
}

export interface ParentCalendarEvent {
  id: string;
  title: string;
  course?: string;
  eventType: string;
  priority?: string;
  startAt: string;
  endAt: string;
  room?: string;
  description?: string;
}

export interface StudentFamilyHub {
  parents: Array<{ id: string; name: string; email: string }>;
  teacherNotes: Array<{
    id: string;
    title: string;
    body: string;
    teacherName: string;
    createdAt: string;
  }>;
  teacherThreads: Array<{
    id: string;
    teacherName: string;
    lastMessagePreview: string | null;
    lastMessageAt: string | null;
  }>;
  parentThreads: Array<{
    id: string;
    name: string;
    lastMessagePreview: string | null;
    lastMessageAt: string | null;
  }>;
}

export interface ParentEducationHub {
  children: ParentChildLink[];
  selectedStudentId: string;
  child: ParentChildLink;
  stats: {
    attendanceRate: number | null;
    absences: number;
    late: number;
    pendingAssignments: number;
    upcomingExams: number;
    weightedAverage: number | null;
    gpa: number | null;
    unreadNotifications: number;
    unreadMessages: number;
  };
  assignments: StudentEducationAssignment[];
  exams: StudentEducationExam[];
  grades: StudentEducationGrade[];
  gradeSummary: StudentGradeSummary;
  attendance: {
    records: StudentEducationAttendanceRecord[];
    summary: { rate: number; absences: number; late: number; excused: number };
  };
  events: ParentCalendarEvent[];
  announcements: TeacherAnnouncement[];
  notifications: ParentNotification[];
  teachers: ParentTeacherContact[];
  upcomingExams: StudentEducationExam[];
  recentGrades: StudentEducationGrade[];
  recentAssignments: StudentEducationAssignment[];
  recentAnnouncements: TeacherAnnouncement[];
}

export interface TeacherEducationHub {
  meta?: {
    className?: string;
    hasOfficialTimetable?: boolean;
    dataSource?: "live" | "empty";
  };
  stats: {
    studentsCount: number;
    pendingSubmissions: number;
    pendingGrading?: number;
    upcomingExams: number;
    classAttendanceRate: number | null;
    averageGrade: number | null;
    submissionRate: number;
    absenceAlerts: number;
    gradesPendingValidation?: number;
    gradesApproved?: number;
    unreadMessages: number;
    unreadNotifications?: number;
    openRequests?: number;
  };
  timetable?: {
    className: string;
    /** Student groups the teacher covers (for detail); scope label is `className` (department hub). */
    groupsSummary?: string | null;
    teacherDisplayName?: string;
    slots: StudentTimetableSlot[];
    todayClasses: StudentTimetableSlot[];
    upcomingSessions?: StudentTimetableSlot[];
    legend?: Array<{ sessionType: string; label: string; color: string }>;
    hasOfficialTimetable?: boolean;
  };
  notifications?: Array<{
    id: string;
    type: string;
    title: string;
    body?: string;
    linkView?: string;
    readAt?: string | null;
    createdAt?: string;
  }>;
  students: TeacherStudentRow[];
  todayClasses?: StudentTimetableSlot[];
  todaySchedule: TeacherWorkspaceEvent[];
  upcomingSessions?: StudentTimetableSlot[];
  submissionsToReview?: Array<{ id?: string; _id?: string }>;
  upcomingExams: TeacherClassExam[];
  pendingAssignments: TeacherClassAssignment[];
  recentAnnouncements: TeacherAnnouncement[];
  announcementHistory?: TeacherAnnouncement[];
  assignmentAnalytics: Array<{
    classAssignmentId: string;
    title: string;
    total: number;
    submitted: number;
    rate: number;
  }>;
  classAssignments: TeacherClassAssignment[];
  classExams: TeacherClassExam[];
  events: TeacherWorkspaceEvent[];
  announcements: TeacherAnnouncement[];
  attendance: {
    records: Array<{
      id?: string;
      studentId: string;
      studentName?: string;
      date: string;
      course: string;
      sessionId?: string;
      sessionTitle?: string;
      subject?: string;
      teacherId?: string;
      teacherName?: string;
      classId?: string | null;
      groupId?: string | null;
      startTime?: string;
      endTime?: string;
      status: string;
      note?: string;
    }>;
    summary: { rate: number; absences: number; late: number; excused?: number };
  };
  grades: unknown[];
  gradeSummary: GradeSummary;
  analytics: { submissionRate: number; attendanceRate: number | null; averageGrade: number | null };
  gradeWorkflow?: { pending: number; approved: number; rejected: number; draft: number };
  parentContacts: unknown[];
  parentLinks?: unknown[];
  studentNotes?: Array<{
    id: string;
    studentId: string;
    studentName: string;
    title: string;
    body: string;
    createdAt?: string;
  }>;
  requests?: Array<{
    id: string;
    title: string;
    requestType: string;
    status: string;
    reviewerNote?: string;
    createdAt?: string;
    reviewedAt?: string;
  }>;
  documentCenter?: { documents: unknown[]; recent: unknown[] };
  documents: Array<{
    id: string;
    title: string;
    description?: string;
    course?: string;
    category?: string;
    kind?: string;
    mimeType?: string;
    size?: number;
    uploadedBy?: string;
    destinationType?: string;
    destinationIds?: string[];
    downloadUrl?: string | null;
    url?: string;
    dataUrl?: string;
    createdAt?: string;
  }>;
  activityHistory?: Array<{
    id: string;
    type: string;
    action: string;
    title: string;
    user: string;
    at: string;
  }>;
  /** Courses this teacher is assigned to teach (full list for dept heads). */
  teachingCourses: string[];
  canManageAllCourses: boolean;
  documentDestinations?: {
    canPickDestinations: boolean;
    groups: Array<{ id: string; name: string; gradeName?: string | null }>;
    grades: Array<{ id: string; name: string }>;
  };
}

export interface AdminGroupCard {
  id: string;
  name: string;
  type: string;
  description: string;
  studentCount: number;
  teacherCount: number;
  attendanceRate: number | null;
  nextClass: { title: string; startAt: string; course?: string } | null;
}

export interface AdminGradeLevel {
  id: string;
  name: string;
  type: string;
  description: string;
  groups: AdminGroupCard[];
}

export interface AdminHierarchy {
  root: { id: string; name: string; type: string };
  grades: AdminGradeLevel[];
  unassignedGroups: AdminGroupCard[];
}

export interface ScheduleSlot {
  day: string;
  startTime?: string;
  endTime?: string;
  subject?: string;
  room?: string;
  professorName?: string;
  courseType?: string;
  title?: string;
  description?: string;
  className?: string;
  groupId?: string;
  groupName?: string;
  sourceIndex?: number;
}

export interface AdminEducationHub {
  stats: {
    totalStudents: number;
    totalTeachers: number;
    totalGroups: number;
    attendanceRate: number | null;
    upcomingExams: number;
    pendingSubmissions: number;
    pendingRequests?: number;
    pendingGradeValidations?: number;
    averagePerformance: number | null;
    recentAnnouncements: Array<{
      id: string;
      title: string;
      content: string;
      pinned?: boolean;
      createdAt: string;
      audience?: string;
      audienceSummary?: string;
      audienceTargets?: Array<{ type: string; workspaceId?: string }>;
    }>;
    upcomingEvents: Array<{
      id: string;
      title: string;
      course?: string;
      startAt: string;
      endAt: string;
      eventType: string;
    }>;
  };
  hierarchy: AdminHierarchy;
  activities: Array<{ type: string; title: string; at: string }>;
  workspace: { id: string; name: string; type: string };
}

export interface AdminGroupDashboard {
  group: {
    id: string;
    name: string;
    type: string;
    description: string;
    schedule: ScheduleSlot[];
    parentWorkspaceId: string | null;
  };
  students: Array<{
    userId: string;
    name: string;
    email: string;
    attendanceRate: number | null;
    averageGrade: number | null;
    status: string;
  }>;
  teachers: Array<{ userId: string; name: string; email: string; teachingCourses?: string[] }>;
  attendance: {
    records: unknown[];
    summary: {
      rate: number;
      absences: number;
      late: number;
      present?: number;
      excused?: number;
      justified?: number;
    };
  };
  exams: unknown[];
  assignments: Array<{
    id: string;
    title: string;
    course: string;
    deadline: string;
    submitted: number;
    total: number;
    rate: number;
  }>;
  events: unknown[];
  grades: unknown[];
}

export interface AdminStudentRow {
  userId: string;
  name: string;
  email: string;
  workspaceId: string;
  groupName: string;
  active: boolean;
  inClass?: boolean;
}

export interface AdminTeacherRow {
  userId: string;
  name: string;
  email: string;
  workspaceId: string;
  /** All class/group workspaces this teacher belongs to. */
  workspaceIds?: string[];
  assignedGroupIds?: string[];
  assignedGroups: string[];
  status: string;
  workload: number;
  teachingCourses?: string[];
}

export interface AdminParentRow {
  id: string;
  parentUserId: string;
  parentName: string;
  parentEmail: string;
  contactPhone?: string;
  emergencyContact?: string;
  address?: string;
  studentUserId: string;
  studentName: string;
  relationship: string;
  workspaceId?: string;
}

export interface PendingGradeRow {
  id: string;
  title: string;
  subject: string;
  grade: number;
  maxGrade: number;
  coefficient: number;
  studentId: string;
  studentName: string;
  workspaceId: string;
  className: string;
  validationStatus: string;
  submittedForValidationAt?: string;
  teacherComment?: string;
}

export interface ImportedGradePreviewRow {
  rowNumber: number;
  gradeId?: string;
  studentEmail: string;
  studentName: string;
  studentId?: string;
  className: string;
  workspaceId?: string;
  subject: string;
  title: string;
  grade: number;
  maxGrade: number;
  coefficient: number;
  comment?: string;
  valid: boolean;
  errors: string[];
}

export interface AdminAttendanceReport {
  records: unknown[];
  courseComparison: Array<{ course: string; rate: number }>;
  riskyAlerts: Array<{ studentId: string; course: string; date: string; note?: string }>;
}

export interface AdminExamsReport {
  exams: unknown[];
  failingStudents: number;
  topPerformers: Array<{ studentId: string; subject: string; grade: number; maxGrade: number }>;
  gradingProgress: number;
}

export interface EducationRequestRow {
  id: string;
  title: string;
  description?: string;
  requestType: string;
  status: "pending" | "under_review" | "approved" | "declined";
  requesterName?: string;
  requesterEmail?: string;
  requesterRole?: string;
  reviewerName?: string | null;
  reviewerNote?: string;
  dateFrom?: string | null;
  dateTo?: string | null;
  course?: string;
  createdAt: string;
  reviewedAt?: string | null;
}

export interface AdminAttendanceGradeTree {
  grades: Array<{
    id: string;
    name: string;
    groups: Array<{
      id: string;
      name: string;
      studentCount: number;
      attendanceRate: number | null;
    }>;
  }>;
  unassignedGroups: Array<{ id: string; name: string; studentCount: number }>;
}

export interface AdminAttendanceSessionColumn {
  key: string;
  sessionId?: string;
  dayKey: string;
  dayLabel: string;
  label: string;
  course: string;
  startTime?: string;
  endTime?: string;
  fromRecord?: boolean;
}

export interface AdminWeeklyAttendance {
  group: { name: string; type: string };
  weekly: {
    weekStart: string;
    weekEnd?: string;
    days: Array<{ label: string; key: string; date: string }>;
    daysWithSessions?: Array<{
      label: string;
      key: string;
      date: string;
      sessions: AdminAttendanceSessionColumn[];
    }>;
    sessions?: AdminAttendanceSessionColumn[];
    rows: Array<{
      studentId: string;
      studentName: string;
      days: Record<
        string,
        {
          status: string;
          displayStatus?: string;
          note: string;
          justified: boolean;
          course?: string;
        } | null
      >;
      sessions?: Record<
        string,
        {
          status: string;
          displayStatus?: string;
          note: string;
          justified: boolean;
          course?: string;
        } | null
      >;
      summary?: {
        present: number;
        absent: number;
        late: number;
        justified: number;
      };
    }>;
    summary?: {
      rate: number;
      present: number;
      justified: number;
      absences: number;
      late: number;
    };
  };
}

export interface AdminExamGroupBlock {
  groupId: string;
  groupName: string;
  exams: Array<{
    id: string;
    title: string;
    subject: string;
    scheduledAt: string;
    status: string;
    examType?: string;
    room?: string;
    coefficient?: number;
    teacherName?: string;
    teacherUserId?: string;
    workspaceId?: string;
  }>;
}

export interface AdminAnalyticsReport {
  overview: AdminEducationHub["stats"];
  attendanceTrend: Array<{ label: string; value: number }>;
  performanceBySubject: Array<{ subject: string; average: number }>;
  teacherWorkload: Array<{ teacherId: string; name: string; groups: number; courses: number }>;
  assignmentCompletion: number;
  engagementScore: number;
}
