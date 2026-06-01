import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import { api, type StartupProject } from "@/lib/api";

export const STARTUP_PROJECT_VIEWS = [
  { view: "tasks", label: "Tasks" },
  { view: "sprints", label: "Sprints" },
  { view: "roadmap", label: "Roadmap" },
  { view: "bugs", label: "Bugs" },
  { view: "deployments", label: "Deployments" },
  { view: "specs", label: "Specs" },
  { view: "docs", label: "Docs" },
  { view: "kpi", label: "KPIs" },
] as const;

type Ctx = {
  projects: StartupProject[];
  projectsLoading: boolean;
  activeProjectId: string | undefined;
  setActiveProjectId: (id: string | undefined) => void;
  projectName: (projectId?: string | null) => string;
  linkToView: (view: string, projectId?: string) => void;
  refreshProjects: () => Promise<void>;
};

const StartupProjectContext = createContext<Ctx | null>(null);

function normalizeProject(p: StartupProject & { _id?: string }): StartupProject {
  const id = p.id ?? (p._id != null ? String(p._id) : "");
  return { ...p, id };
}

export function StartupProjectProvider({
  workspaceId,
  sector,
  projectId,
  children,
}: {
  workspaceId: string;
  sector: string;
  projectId?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate({ from: "/dashboard/$sector" });
  const [projects, setProjects] = useState<StartupProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);

  const refreshProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      const res = await api.startup.listProjects(workspaceId);
      setProjects(res.projects.map(normalizeProject));
    } finally {
      setProjectsLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void refreshProjects();
  }, [refreshProjects]);

  const activeProjectId = useMemo(() => {
    if (!projectId) return undefined;
    return projects.some((p) => p.id === projectId) ? projectId : projectId;
  }, [projectId, projects]);

  const setActiveProjectId = useCallback(
    (id: string | undefined) => {
      navigate({
        to: "/dashboard/$sector",
        params: { sector },
        search: (prev) => ({
          ...prev,
          projectId: id || undefined,
        }),
      });
    },
    [navigate, sector],
  );

  const linkToView = useCallback(
    (view: string, pid?: string) => {
      navigate({
        to: "/dashboard/$sector",
        params: { sector },
        search: (prev) => ({
          ...prev,
          view,
          projectId: pid ?? prev.projectId ?? undefined,
        }),
      });
    },
    [navigate, sector],
  );

  const projectName = useCallback(
    (pid?: string | null) => {
      if (!pid) return "—";
      return projects.find((p) => p.id === pid)?.title ?? "Project";
    },
    [projects],
  );

  const value = useMemo(
    () => ({
      projects,
      projectsLoading,
      activeProjectId,
      setActiveProjectId,
      projectName,
      linkToView,
      refreshProjects,
    }),
    [
      projects,
      projectsLoading,
      activeProjectId,
      setActiveProjectId,
      projectName,
      linkToView,
      refreshProjects,
    ],
  );

  return (
    <StartupProjectContext.Provider value={value}>{children}</StartupProjectContext.Provider>
  );
}

export function useStartupProject() {
  const ctx = useContext(StartupProjectContext);
  if (!ctx) {
    throw new Error("useStartupProject must be used within StartupProjectProvider");
  }
  return ctx;
}

/** Optional hook for views that may render outside provider (should not happen). */
export function useStartupProjectOptional() {
  return useContext(StartupProjectContext);
}
