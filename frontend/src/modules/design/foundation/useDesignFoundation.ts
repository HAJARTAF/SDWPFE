import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const designKeys = {
  all: (ws: string) => ["design-foundation", ws] as const,
  projects: (ws: string) => [...designKeys.all(ws), "projects"] as const,
  project: (ws: string, id: string) => [...designKeys.all(ws), "project", id] as const,
  tasks: (ws: string, projectId?: string) =>
    [...designKeys.all(ws), "tasks", projectId ?? "all"] as const,
  approvals: (ws: string) => [...designKeys.all(ws), "approvals"] as const,
  files: (ws: string, projectId?: string) =>
    [...designKeys.all(ws), "files", projectId ?? "all"] as const,
  workflow: (ws: string) => [...designKeys.all(ws), "workflow"] as const,
  notifications: (ws: string) => [...designKeys.all(ws), "notifications"] as const,
  comments: (ws: string, projectId?: string) =>
    [...designKeys.all(ws), "comments", projectId ?? "all"] as const,
  analytics: (ws: string) => [...designKeys.all(ws), "analytics"] as const,
};

export function useDesignProjects(workspaceId?: string) {
  return useQuery({
    queryKey: designKeys.projects(workspaceId ?? ""),
    queryFn: () => api.design.listProjects(workspaceId!),
    enabled: Boolean(workspaceId),
    refetchInterval: 12000,
  });
}

export function useDesignProjectDetail(workspaceId?: string, projectId?: string) {
  return useQuery({
    queryKey: designKeys.project(workspaceId ?? "", projectId ?? ""),
    queryFn: () => api.design.getProject(workspaceId!, projectId!),
    enabled: Boolean(workspaceId && projectId),
    refetchInterval: 12000,
  });
}

export function useDesignTasks(workspaceId?: string, projectId?: string) {
  return useQuery({
    queryKey: designKeys.tasks(workspaceId ?? "", projectId),
    queryFn: () => api.design.listTasks(workspaceId!, { projectId }),
    enabled: Boolean(workspaceId),
    refetchInterval: 8000,
  });
}

export function useDesignApprovals(workspaceId?: string) {
  return useQuery({
    queryKey: designKeys.approvals(workspaceId ?? ""),
    queryFn: () => api.design.listApprovals(workspaceId!),
    enabled: Boolean(workspaceId),
    refetchInterval: 8000,
  });
}

export function useDesignFiles(workspaceId?: string, projectId?: string) {
  return useQuery({
    queryKey: designKeys.files(workspaceId ?? "", projectId),
    queryFn: () => api.design.listFiles(workspaceId!, { projectId }),
    enabled: Boolean(workspaceId),
    refetchInterval: 12000,
  });
}

export function useDesignTeamWorkflow(workspaceId?: string, date?: string) {
  return useQuery({
    queryKey: [...designKeys.workflow(workspaceId ?? ""), date ?? "today"],
    queryFn: () => api.design.getTeamWorkflow(workspaceId!, { date }),
    enabled: Boolean(workspaceId),
    refetchInterval: 10000,
  });
}

export function useDesignNotifications(workspaceId?: string) {
  return useQuery({
    queryKey: designKeys.notifications(workspaceId ?? ""),
    queryFn: () => api.design.listNotifications(workspaceId!),
    enabled: Boolean(workspaceId),
    refetchInterval: 8000,
  });
}

export function useDesignWorkspaceAnalytics(workspaceId?: string) {
  return useQuery({
    queryKey: designKeys.analytics(workspaceId ?? ""),
    queryFn: () => api.design.getWorkspaceAnalytics(workspaceId!),
    enabled: Boolean(workspaceId),
    refetchInterval: 15000,
  });
}

export function useDesignComments(workspaceId?: string, projectId?: string) {
  return useQuery({
    queryKey: designKeys.comments(workspaceId ?? "", projectId),
    queryFn: () => api.design.listComments(workspaceId!, { projectId }),
    enabled: Boolean(workspaceId),
    refetchInterval: 8000,
  });
}

export function useDesignFoundationMutations(workspaceId: string) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: designKeys.all(workspaceId) });

  const createProject = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.design.createProject(workspaceId, body),
    onSuccess: invalidate,
  });

  const updateProject = useMutation({
    mutationFn: ({ projectId, body }: { projectId: string; body: Record<string, unknown> }) =>
      api.design.updateProject(workspaceId, projectId, body),
    onSuccess: invalidate,
  });

  const createTask = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.design.createTask(workspaceId, body),
    onSuccess: invalidate,
  });

  const updateTask = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: Record<string, unknown> }) =>
      api.design.updateTask(workspaceId, taskId, body),
    onSuccess: invalidate,
  });

  const approve = useMutation({
    mutationFn: ({ approvalId, body }: { approvalId: string; body?: Record<string, unknown> }) =>
      api.design.approve(workspaceId, approvalId, body),
    onSuccess: invalidate,
  });

  const reject = useMutation({
    mutationFn: ({ approvalId, body }: { approvalId: string; body?: Record<string, unknown> }) =>
      api.design.reject(workspaceId, approvalId, body),
    onSuccess: invalidate,
  });

  const requestChanges = useMutation({
    mutationFn: ({ approvalId, body }: { approvalId: string; body?: Record<string, unknown> }) =>
      api.design.requestApprovalChanges(workspaceId, approvalId, body),
    onSuccess: invalidate,
  });

  const createDailyWorkflow = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.design.createDailyWorkflow(workspaceId, body),
    onSuccess: invalidate,
  });

  const uploadFile = useMutation({
    mutationFn: (formData: FormData) => api.design.uploadFile(workspaceId, formData),
    onSuccess: invalidate,
  });

  const createComment = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.design.createComment(workspaceId, body),
    onSuccess: invalidate,
  });

  const markNotificationRead = useMutation({
    mutationFn: (notificationId: string) =>
      api.design.markNotificationRead(workspaceId, notificationId),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: designKeys.notifications(workspaceId) }),
  });

  const markAllNotificationsRead = useMutation({
    mutationFn: () => api.design.markAllNotificationsRead(workspaceId),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: designKeys.notifications(workspaceId) }),
  });

  return {
    createProject,
    updateProject,
    createTask,
    updateTask,
    approve,
    reject,
    requestChanges,
    createDailyWorkflow,
    uploadFile,
    createComment,
    markNotificationRead,
    markAllNotificationsRead,
  };
}
