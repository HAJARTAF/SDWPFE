import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "@tanstack/react-router";
import { api, ApiClientError, type StartupProject, type StartupTeam } from "@/lib/api";
import { notify } from "@/lib/feedback";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import {
  StartupProjectTeamSheet,
  type ProjectTeamMember,
} from "@/components/startup/StartupProjectTeamSheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import type { StartupPersona } from "@/modules/startup/startupRoles";
import { STARTUP_PROJECT_VIEWS, useStartupProject } from "@/modules/startup/StartupProjectContext";

type TeamMember = { id: string; name: string; role: string };

const PROJECT_TYPES = [
  "development",
  "mobile_app",
  "web_application",
  "ai_project",
  "research",
  "internal",
  "maintenance",
] as const;
const STATUSES = ["planning", "active", "paused", "released", "archived"] as const;
const PRIORITIES = ["low", "medium", "high", "critical"] as const;

const emptyForm = () => ({
  title: "",
  description: "",
  projectType: "development" as string,
  status: "planning" as string,
  priority: "medium" as string,
  deadline: "",
  teamId: "",
  clientUserId: "",
  clientName: "",
  tags: "",
  assignedDevelopers: [] as string[],
  repositoryUrl: "",
  repositoryLabel: "Repository",
  deploymentUrl: "",
  deploymentLabel: "Staging / Production",
});

function formatDate(d?: string) {
  if (!d) return null;
  try {
    return new Date(d).toLocaleDateString();
  } catch {
    return null;
  }
}

function labelize(value?: string) {
  if (!value) return "—";
  return value.replace(/_/g, " ");
}

export function StartupProjects({
  workspaceId,
  persona,
  readOnly,
}: {
  workspaceId: string;
  persona: StartupPersona;
  readOnly?: boolean;
}) {
  const canEdit = !readOnly && (persona === "team_leader" || persona === "admin_tenant");
  const { sector } = useParams({ from: "/dashboard/$sector" });
  const { linkToView, setActiveProjectId, refreshProjects } = useStartupProject();
  const [projects, setProjects] = useState<StartupProject[]>([]);
  const [teams, setTeams] = useState<StartupTeam[]>([]);
  const [workspaceMembers, setWorkspaceMembers] = useState<ProjectTeamMember[]>([]);
  const [developers, setDevelopers] = useState<TeamMember[]>([]);
  const [clients, setClients] = useState<TeamMember[]>([]);
  const [teamSheetProject, setTeamSheetProject] = useState<StartupProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, members, teamsRes] = await Promise.all([
        api.startup.listProjects(workspaceId),
        api.workspaces.listMembers(workspaceId),
        api.startup.listTeams(workspaceId),
      ]);
      setProjects(res.projects);
      setTeams(teamsRes.teams);
      const userId = (u: { id?: string; _id?: string }) =>
        u.id ?? (u._id != null ? String(u._id) : "");
      setWorkspaceMembers(
        members.members
          .map((m) => ({
            id: userId(m.user),
            name: m.user.name,
            email: m.user.email,
          }))
          .filter((m) => m.id),
      );
      if (canEdit) {
        setDevelopers(
          members.members
            .filter((m) => m.workspaceRole === "member")
            .map((m) => ({
              id: userId(m.user),
              name: m.user.name,
              role: "Member",
            }))
            .filter((m) => m.id),
        );
        setClients(
          members.members
            .filter((m) => m.workspaceRole === "viewer")
            .map((m) => ({
              id: userId(m.user),
              name: m.user.name,
              role: "Client",
            }))
            .filter((m) => m.id),
        );
      }
    } finally {
      setLoading(false);
    }
  }, [workspaceId, canEdit]);

  useEffect(() => {
    load();
  }, [load]);

  function updateForm<K extends keyof ReturnType<typeof emptyForm>>(
    key: K,
    value: ReturnType<typeof emptyForm>[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleDeveloper(id: string) {
    setForm((prev) => ({
      ...prev,
      assignedDevelopers: prev.assignedDevelopers.includes(id)
        ? prev.assignedDevelopers.filter((d) => d !== id)
        : [...prev.assignedDevelopers, id],
    }));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (!form.title.trim()) {
      setFormError("Project title is required.");
      return;
    }

    const repositoryLinks = form.repositoryUrl.trim()
      ? [{ label: form.repositoryLabel.trim() || "Repository", url: form.repositoryUrl.trim() }]
      : [];
    const deploymentLinks = form.deploymentUrl.trim()
      ? [{ label: form.deploymentLabel.trim() || "Deployment", url: form.deploymentUrl.trim() }]
      : [];

    setSaving(true);
    try {
      const tags = form.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const { project: created } = await api.startup.createProject(workspaceId, {
        title: form.title.trim(),
        description: form.description.trim(),
        projectType: form.projectType,
        status: form.status,
        priority: form.priority,
        deadline: form.deadline || undefined,
        teamId: form.teamId || undefined,
        clientUserId: form.clientUserId || undefined,
        clientName: form.clientName.trim() || undefined,
        tags,
        assignedDevelopers: form.assignedDevelopers,
        repositoryLinks,
        deploymentLinks,
      });
      setForm(emptyForm());
      setFormSuccess("Project created. Your team can start working from the details below.");
      await load();
      await refreshProjects();
      if (created?.id) setActiveProjectId(created.id);
    } catch (err) {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not create project.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function archiveProject(id: string) {
    try {
      await api.startup.updateProject(workspaceId, id, { status: "archived", archived: true });
      notify.success("Project archived");
      await load();
      await refreshProjects();
    } catch (err) {
      notify.error(err instanceof ApiClientError ? err.message : "Could not archive project");
    }
  }

  async function deleteProject(id: string) {
    if (!window.confirm("Delete this project permanently?")) return;
    try {
      await api.startup.deleteProject(workspaceId, id);
      notify.success("Project deleted");
      await load();
      await refreshProjects();
    } catch (err) {
      notify.error(err instanceof ApiClientError ? err.message : "Could not delete project");
    }
  }

  const isDeveloperView = persona === "member";

  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const memberDirectory = useMemo(
    () => new Map(workspaceMembers.map((m) => [m.id, m])),
    [workspaceMembers],
  );

  function projectTeam(project: StartupProject): StartupTeam | null {
    if (!project.teamId) return null;
    return teamById.get(project.teamId) ?? null;
  }

  function projectTeamMembers(project: StartupProject): ProjectTeamMember[] {
    const team = projectTeam(project);
    if (team?.members?.length) {
      return team.members.map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
      }));
    }
    if (team?.memberIds?.length) {
      return team.memberIds
        .map((id) => memberDirectory.get(id))
        .filter((m): m is ProjectTeamMember => Boolean(m));
    }
    const devIds = project.assignedDevelopers ?? [];
    return devIds
      .map((id) => memberDirectory.get(String(id)))
      .filter((m): m is ProjectTeamMember => Boolean(m));
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow={
          isDeveloperView ? "Assigned work" : persona === "team_leader" ? "Projects" : "Projects"
        }
        title={isDeveloperView ? "My projects" : "Products & initiatives"}
        description={
          isDeveloperView
            ? "Projects assigned to you — scope, timeline, repository links, and specs."
            : "Create and manage projects with team, client, deadline, and delivery links."
        }
      />

      {canEdit ? (
        <Panel title="New project brief">
          {formError ? (
            <p className="mb-3 text-sm text-destructive" role="alert">
              {formError}
            </p>
          ) : null}
          {formSuccess ? (
            <p className="mb-3 text-sm text-emerald-600 dark:text-emerald-400" role="status">
              {formSuccess}
            </p>
          ) : null}
          <form onSubmit={handleCreate} className="space-y-6">
            <section className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="proj-title">Project title *</Label>
                <Input
                  id="proj-title"
                  value={form.title}
                  onChange={(e) => updateForm("title", e.target.value)}
                  placeholder="e.g. Mobile app v2"
                  required
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="proj-desc">Description & goals</Label>
                <Textarea
                  id="proj-desc"
                  value={form.description}
                  onChange={(e) => updateForm("description", e.target.value)}
                  placeholder="What are we building, for whom, success criteria, tech constraints, and key deliverables…"
                  rows={5}
                />
              </div>
            </section>

            <section>
              <h3 className="text-sm font-medium mb-3">Details</h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="proj-type">Project type</Label>
                  <select
                    id="proj-type"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.projectType}
                    onChange={(e) => updateForm("projectType", e.target.value)}
                  >
                    {PROJECT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {labelize(t)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proj-status">Status</Label>
                  <select
                    id="proj-status"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.status}
                    onChange={(e) => updateForm("status", e.target.value)}
                  >
                    {STATUSES.filter((s) => s !== "archived").map((s) => (
                      <option key={s} value={s}>
                        {labelize(s)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proj-priority">Priority</Label>
                  <select
                    id="proj-priority"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.priority}
                    onChange={(e) => updateForm("priority", e.target.value)}
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proj-deadline">Deadline</Label>
                  <Input
                    id="proj-deadline"
                    type="date"
                    value={form.deadline}
                    onChange={(e) => updateForm("deadline", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proj-team">Team</Label>
                  <select
                    id="proj-team"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.teamId}
                    onChange={(e) => updateForm("teamId", e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proj-client">Client (workspace user)</Label>
                  <select
                    id="proj-client"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.clientUserId}
                    onChange={(e) => updateForm("clientUserId", e.target.value)}
                  >
                    <option value="">None</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proj-client-name">Client name (external)</Label>
                  <Input
                    id="proj-client-name"
                    value={form.clientName}
                    onChange={(e) => updateForm("clientName", e.target.value)}
                    placeholder="If not a workspace user"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="proj-tags">Tags (comma-separated)</Label>
                  <Input
                    id="proj-tags"
                    value={form.tags}
                    onChange={(e) => updateForm("tags", e.target.value)}
                    placeholder="mvp, mobile, q2"
                  />
                </div>
              </div>
            </section>

            <section>
              <h3 className="text-sm font-medium mb-3">Assigned members</h3>
              {developers.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Invite members to the workspace to assign them here.
                </p>
              ) : (
                <ul className="space-y-2 rounded-md border border-input p-3 max-h-40 overflow-y-auto">
                  {developers.map((d) => (
                    <li key={d.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        id={`dev-${d.id}`}
                        checked={form.assignedDevelopers.includes(d.id)}
                        onChange={() => toggleDeveloper(d.id)}
                        className="rounded border-input"
                      />
                      <label htmlFor={`dev-${d.id}`} className="cursor-pointer">
                        {d.name}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3 className="text-sm font-medium mb-3">Links & environments</h3>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="repo-label">Repo label</Label>
                  <Input
                    id="repo-label"
                    value={form.repositoryLabel}
                    onChange={(e) => updateForm("repositoryLabel", e.target.value)}
                  />
                  <Label htmlFor="repo-url">Repository URL</Label>
                  <Input
                    id="repo-url"
                    type="url"
                    value={form.repositoryUrl}
                    onChange={(e) => updateForm("repositoryUrl", e.target.value)}
                    placeholder="https://github.com/org/repo"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="deploy-label">Environment label</Label>
                  <Input
                    id="deploy-label"
                    value={form.deploymentLabel}
                    onChange={(e) => updateForm("deploymentLabel", e.target.value)}
                  />
                  <Label htmlFor="deploy-url">Deployment / staging URL</Label>
                  <Input
                    id="deploy-url"
                    type="url"
                    value={form.deploymentUrl}
                    onChange={(e) => updateForm("deploymentUrl", e.target.value)}
                    placeholder="https://app.staging.example.com"
                  />
                </div>
              </div>
            </section>

            <Button type="submit" disabled={saving || !form.title.trim()}>
              {saving ? "Creating…" : "Create project"}
            </Button>
          </form>
        </Panel>
      ) : null}

      {projects.length === 0 ? (
        <StartupEmpty
          message={
            isDeveloperView
              ? "No projects assigned to you yet. Your product manager can add you under Projects → Assigned developers when creating or editing a project."
              : "No projects yet. Create your first product initiative."
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {projects.map((p) => (
            <Panel key={p.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-semibold text-lg">{p.title}</h3>
                <span className="text-xs rounded-full bg-muted px-2 py-0.5 capitalize">
                  {labelize(p.status)}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {labelize(p.projectType)} · {labelize(p.priority)} priority ·{" "}
                {p.completionPercentage ?? 0}% complete
                {p.clientName ? ` · Client: ${p.clientName}` : ""}
              </p>
              {p.tags && p.tags.length > 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">Tags: {p.tags.join(", ")}</p>
              ) : null}
              {p.description ? (
                <p className="mt-3 text-sm text-muted-foreground whitespace-pre-wrap">
                  {p.description}
                </p>
              ) : null}
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <dt className="text-muted-foreground">Deadline</dt>
                  <dd className="font-medium">{formatDate(p.deadline) ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Team</dt>
                  <dd className="font-medium">{projectTeam(p)?.name ?? "Unassigned"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">People on project</dt>
                  <dd className="font-medium">{projectTeamMembers(p).length}</dd>
                </div>
              </dl>
              {(p.repositoryLinks?.length ?? 0) > 0 || (p.deploymentLinks?.length ?? 0) > 0 ? (
                <div className="mt-4 flex flex-wrap gap-3 text-sm">
                  {p.repositoryLinks?.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                    >
                      {link.label || "Repo"}
                    </a>
                  ))}
                  {p.deploymentLinks?.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                    >
                      {link.label || "Deploy"}
                    </a>
                  ))}
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
                <Button type="button" size="sm" onClick={() => setActiveProjectId(p.id)}>
                  {isDeveloperView ? "Work on this project" : "Focus project"}
                </Button>
                {canEdit && p.status !== "archived" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void archiveProject(p.id)}
                  >
                    Archive
                  </Button>
                ) : null}
                {canEdit ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => void deleteProject(p.id)}
                  >
                    Delete
                  </Button>
                ) : null}
                {STARTUP_PROJECT_VIEWS.map((item) => (
                  <Button
                    key={item.view}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => linkToView(item.view, p.id)}
                  >
                    {item.label}
                  </Button>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setTeamSheetProject(p)}
                >
                  Team
                </Button>
              </div>
            </Panel>
          ))}
        </div>
      )}

      <StartupProjectTeamSheet
        open={teamSheetProject != null}
        onOpenChange={(open) => {
          if (!open) setTeamSheetProject(null);
        }}
        project={teamSheetProject}
        team={teamSheetProject ? projectTeam(teamSheetProject) : null}
        members={teamSheetProject ? projectTeamMembers(teamSheetProject) : []}
        workspaceId={workspaceId}
        sector={sector}
      />
    </div>
  );
}
