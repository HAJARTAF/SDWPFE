import { useCallback, useEffect, useState } from "react";
import { api, ApiClientError, type StartupProject } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import type { StartupPersona } from "@/modules/startup/startupRoles";
import {
  STARTUP_PROJECT_VIEWS,
  useStartupProject,
} from "@/modules/startup/StartupProjectContext";

type TeamMember = { id: string; name: string; role: string };

const CATEGORIES = ["product", "feature", "platform", "infrastructure", "growth", "other"] as const;
const PRODUCT_TYPES = ["saas", "mobile", "api", "ai", "marketplace", "agency", "other"] as const;
const STATUSES = ["planning", "active", "paused", "released", "archived"] as const;
const PRIORITIES = ["low", "medium", "high", "critical"] as const;
const ROADMAP_STAGES = ["discovery", "mvp", "beta", "ga", "scale"] as const;

const emptyForm = () => ({
  title: "",
  description: "",
  category: "product" as string,
  productType: "saas" as string,
  status: "planning" as string,
  priority: "medium" as string,
  roadmapStage: "discovery" as string,
  releaseVersion: "",
  startDate: "",
  releaseDate: "",
  estimatedBudget: "",
  assignedProductManager: "",
  assignedDevelopers: [] as string[],
  repositoryUrl: "",
  repositoryLabel: "Repository",
  deploymentUrl: "",
  deploymentLabel: "Staging / Production",
  milestoneTitle: "",
  milestoneDescription: "",
  milestoneTargetDate: "",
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
  const canEdit = !readOnly && (persona === "product_manager" || persona === "founder");
  const canSetBudget = persona === "product_manager";
  const { linkToView, setActiveProjectId, refreshProjects } = useStartupProject();
  const [projects, setProjects] = useState<StartupProject[]>([]);
  const [developers, setDevelopers] = useState<TeamMember[]>([]);
  const [managers, setManagers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.startup.listProjects(workspaceId);
      setProjects(res.projects);
      if (canEdit) {
        const members = await api.workspaces.listMembers(workspaceId);
        const userId = (u: { id?: string; _id?: string }) =>
          u.id ?? (u._id != null ? String(u._id) : "");
        setDevelopers(
          members.members
            .filter((m) => m.workspaceRole === "member")
            .map((m) => ({
              id: userId(m.user),
              name: m.user.name,
              role: "Developer / Tech Lead",
            }))
            .filter((m) => m.id),
        );
        setManagers(
          members.members
            .filter((m) => ["manager", "admin", "owner"].includes(m.workspaceRole))
            .map((m) => ({
              id: userId(m.user),
              name: m.user.name,
              role: m.workspaceRole === "manager" ? "Product Manager" : "Leadership",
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

  function updateForm<K extends keyof ReturnType<typeof emptyForm>>(key: K, value: ReturnType<typeof emptyForm>[K]) {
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
      const { project: created } = await api.startup.createProject(workspaceId, {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        productType: form.productType,
        status: form.status,
        priority: form.priority,
        roadmapStage: form.roadmapStage,
        releaseVersion: form.releaseVersion.trim(),
        startDate: form.startDate || undefined,
        releaseDate: form.releaseDate || undefined,
        ...(canSetBudget
          ? { estimatedBudget: form.estimatedBudget ? Number(form.estimatedBudget) : 0 }
          : {}),
        assignedProductManager: form.assignedProductManager || undefined,
        assignedDevelopers: form.assignedDevelopers,
        repositoryLinks,
        deploymentLinks,
        milestoneTitle: form.milestoneTitle.trim() || undefined,
        milestoneDescription: form.milestoneDescription.trim() || undefined,
        milestoneTargetDate: form.milestoneTargetDate || undefined,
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

  const isDeveloperView = persona === "developer";

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow={isDeveloperView ? "Assigned work" : persona === "product_manager" ? "Product" : "Projects"}
        title={isDeveloperView ? "My projects" : "Products & initiatives"}
        description={
          isDeveloperView
            ? "Full briefs from your product manager: scope, timeline, repository links, milestones, and specs for everything assigned to you."
            : "Define full project briefs so engineers, PMs, and stakeholders know scope, timeline, links, and ownership."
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
              <h3 className="text-sm font-medium mb-3">Classification</h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="proj-category">Category</Label>
                  <select
                    id="proj-category"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.category}
                    onChange={(e) => updateForm("category", e.target.value)}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {labelize(c)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proj-type">Product type</Label>
                  <select
                    id="proj-type"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.productType}
                    onChange={(e) => updateForm("productType", e.target.value)}
                  >
                    {PRODUCT_TYPES.map((t) => (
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
                  <Label htmlFor="proj-stage">Roadmap stage</Label>
                  <select
                    id="proj-stage"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.roadmapStage}
                    onChange={(e) => updateForm("roadmapStage", e.target.value)}
                  >
                    {ROADMAP_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {labelize(s)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proj-version">Target release version</Label>
                  <Input
                    id="proj-version"
                    value={form.releaseVersion}
                    onChange={(e) => updateForm("releaseVersion", e.target.value)}
                    placeholder="e.g. 1.0.0"
                  />
                </div>
              </div>
            </section>

            <section>
              <h3 className="text-sm font-medium mb-3">Timeline & budget</h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="proj-start">Start date</Label>
                  <Input
                    id="proj-start"
                    type="date"
                    value={form.startDate}
                    onChange={(e) => updateForm("startDate", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proj-release">Target release date</Label>
                  <Input
                    id="proj-release"
                    type="date"
                    value={form.releaseDate}
                    onChange={(e) => updateForm("releaseDate", e.target.value)}
                  />
                </div>
                {canSetBudget ? (
                  <div className="space-y-2">
                    <Label htmlFor="proj-budget">Estimated budget (USD)</Label>
                    <Input
                      id="proj-budget"
                      type="number"
                      min={0}
                      step={100}
                      value={form.estimatedBudget}
                      onChange={(e) => updateForm("estimatedBudget", e.target.value)}
                      placeholder="0"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">Estimated budget</Label>
                    <p className="text-sm text-muted-foreground pt-2">
                      Set by the product manager in{" "}
                      <span className="font-medium text-foreground">Funding</span>.
                    </p>
                  </div>
                )}
              </div>
            </section>

            <section>
              <h3 className="text-sm font-medium mb-3">Team</h3>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="proj-pm">Product manager owner</Label>
                  <select
                    id="proj-pm"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.assignedProductManager}
                    onChange={(e) => updateForm("assignedProductManager", e.target.value)}
                  >
                    <option value="">— Optional —</option>
                    {managers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Assigned developers / tech leads</Label>
                  {developers.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Invite developers to the workspace to assign them here.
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
                </div>
              </div>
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

            <section>
              <h3 className="text-sm font-medium mb-3">First milestone (optional)</h3>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="ms-title">Milestone title</Label>
                  <Input
                    id="ms-title"
                    value={form.milestoneTitle}
                    onChange={(e) => updateForm("milestoneTitle", e.target.value)}
                    placeholder="e.g. MVP feature-complete"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="ms-desc">Milestone notes</Label>
                  <Textarea
                    id="ms-desc"
                    value={form.milestoneDescription}
                    onChange={(e) => updateForm("milestoneDescription", e.target.value)}
                    rows={2}
                    placeholder="Scope for this milestone…"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ms-date">Target date</Label>
                  <Input
                    id="ms-date"
                    type="date"
                    value={form.milestoneTargetDate}
                    onChange={(e) => updateForm("milestoneTargetDate", e.target.value)}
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
              {p.productManager ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  Product manager:{" "}
                  <span className="font-medium text-foreground">{p.productManager.name}</span>
                  {p.productManager.email ? (
                    <span className="text-muted-foreground"> · {p.productManager.email}</span>
                  ) : null}
                </p>
              ) : null}
              <p className="mt-1 text-xs text-muted-foreground">
                {labelize(p.category)} · {labelize(p.productType)} · {labelize(p.priority)}{" "}
                priority · {p.completionPercentage ?? 0}% complete
              </p>
              {p.description ? (
                <p className="mt-3 text-sm text-muted-foreground whitespace-pre-wrap">{p.description}</p>
              ) : null}
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <dt className="text-muted-foreground">Roadmap stage</dt>
                  <dd className="font-medium capitalize">{labelize(p.roadmapStage)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Release</dt>
                  <dd className="font-medium">{p.releaseVersion || "—"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Start</dt>
                  <dd className="font-medium">{formatDate(p.startDate) ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Target release</dt>
                  <dd className="font-medium">{formatDate(p.releaseDate) ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Budget</dt>
                  <dd className="font-medium">
                    ${(p.estimatedBudget ?? 0).toLocaleString()}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Developers assigned</dt>
                  <dd className="font-medium">{p.assignedDevelopers?.length ?? 0}</dd>
                </div>
              </dl>
              {p.milestones && p.milestones.length > 0 ? (
                <div className="mt-4">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Milestones</p>
                  <ul className="text-sm space-y-1">
                    {p.milestones.map((m) => (
                      <li key={m.id ?? m.title}>
                        {m.title}
                        {m.targetDate ? ` · ${formatDate(m.targetDate)}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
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
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
