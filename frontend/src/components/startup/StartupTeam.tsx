import { useCallback, useEffect, useState } from "react";
import {
  api,
  ApiClientError,
  type StartupHub,
  type StartupProject,
  type StartupTeam as StartupTeamType,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/dashboard/widgets";
import { StartupPageHeader, PresenceDot } from "@/modules/startup/startupShared";
import { useStartupPresence } from "@/modules/startup/useStartupPresence";
import { notify } from "@/lib/feedback";

function memberUserId(user?: { id?: string; _id?: string } | null): string {
  if (!user) return "";
  return String(user.id ?? user._id ?? "");
}

export function StartupTeam({
  hub,
  workspaceId,
  canManage,
}: {
  hub: StartupHub;
  workspaceId: string;
  canManage: boolean;
}) {
  const { presence } = useStartupPresence(workspaceId);
  const [teams, setTeams] = useState<StartupTeamType[]>(hub.teams ?? []);
  const [projects, setProjects] = useState<StartupProject[]>(hub.projects ?? []);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [assignTeamId, setAssignTeamId] = useState("");
  const [assignProjectId, setAssignProjectId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [teamsRes, projectsRes] = await Promise.all([
        api.startup.listTeams(workspaceId),
        api.startup.listProjects(workspaceId),
      ]);
      setTeams(teamsRes.teams);
      setProjects(projectsRes.projects);
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not load teams");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const merged = hub.members.map((m) => {
    const p = presence.find((x) => String(x.userId) === memberUserId(m.user));
    return { ...m, live: p };
  });

  async function handleCreateTeam() {
    if (!name.trim()) return;
    try {
      await api.startup.createTeam(workspaceId, {
        name: name.trim(),
        description,
        memberIds: selectedMembers,
      });
      notify.success("Team created");
      setName("");
      setDescription("");
      setSelectedMembers([]);
      await load();
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not create team");
    }
  }

  async function handleDeleteTeam(teamId: string) {
    try {
      await api.startup.deleteTeam(workspaceId, teamId);
      notify.success("Team removed");
      await load();
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not delete team");
    }
  }

  async function handleAssignProject() {
    if (!assignTeamId || !assignProjectId) return;
    try {
      await api.startup.assignProjectToTeam(workspaceId, assignTeamId, assignProjectId);
      notify.success("Project assigned to team");
      setAssignProjectId("");
      await load();
    } catch (e) {
      const details =
        e instanceof ApiClientError && e.details && typeof e.details === "object"
          ? Object.values(e.details as Record<string, string>).join(" · ")
          : "";
      notify.error(
        e instanceof ApiClientError
          ? details
            ? `${e.message}: ${details}`
            : e.message
          : "Could not assign project",
      );
    }
  }

  function toggleMember(userId: string) {
    if (!userId) return;
    setSelectedMembers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  function isMemberSelected(user?: { id?: string; _id?: string } | null) {
    const uid = memberUserId(user);
    return uid !== "" && selectedMembers.includes(uid);
  }

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Teams"
        title="Team management"
        description="Create teams, assign members and projects. Assigned teams receive tasks, roadmap, sprints, and notifications."
      />

      {canManage ? (
        <Panel title="Create team">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <Label htmlFor="team-name">Team name</Label>
              <Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="team-desc">Description</Label>
              <Input
                id="team-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
          <div className="mt-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Members</p>
            <div className="flex flex-wrap gap-2">
              {merged.map((m) => {
                const uid = memberUserId(m.user);
                return (
                  <Button
                    key={m.id}
                    type="button"
                    size="sm"
                    variant={isMemberSelected(m.user) ? "default" : "outline"}
                    aria-pressed={isMemberSelected(m.user)}
                    disabled={!uid}
                    onClick={() => toggleMember(uid)}
                  >
                    {m.user?.name ?? "Member"}
                  </Button>
                );
              })}
            </div>
          </div>
          <Button className="mt-4" onClick={() => void handleCreateTeam()} disabled={!name.trim()}>
            Create team
          </Button>
        </Panel>
      ) : null}

      {canManage ? (
        <Panel title="Assign project to team">
          <div className="flex flex-wrap gap-2 items-end">
            <div>
              <Label>Team</Label>
              <select
                className="h-9 rounded-md border px-2 text-sm"
                value={assignTeamId}
                onChange={(e) => setAssignTeamId(e.target.value)}
              >
                <option value="">Select team</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Project</Label>
              <select
                className="h-9 rounded-md border px-2 text-sm"
                value={assignProjectId}
                onChange={(e) => setAssignProjectId(e.target.value)}
              >
                <option value="">Select project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <Button
              onClick={() => void handleAssignProject()}
              disabled={!assignTeamId || !assignProjectId}
            >
              Assign
            </Button>
          </div>
        </Panel>
      ) : null}

      <div className="space-y-2">
        {loading ? <p className="text-sm text-muted-foreground">Loading teams…</p> : null}
        {teams.map((team) => (
          <Panel key={team.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">{team.name}</p>
                {team.description ? (
                  <p className="text-sm text-muted-foreground">{team.description}</p>
                ) : null}
                <p className="mt-2 text-xs text-muted-foreground">
                  {team.members?.length ?? 0} members · {team.projectIds?.length ?? 0} projects
                </p>
                {team.members?.length ? (
                  <p className="mt-1 text-xs">{team.members.map((m) => m.name).join(", ")}</p>
                ) : null}
              </div>
              {canManage ? (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => void handleDeleteTeam(team.id)}
                >
                  Delete
                </Button>
              ) : null}
            </div>
          </Panel>
        ))}
        {!loading && teams.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No teams yet. Create one to organize members and projects.
          </p>
        ) : null}
      </div>

      <Panel title="Workspace members">
        <ul className="space-y-2">
          {merged.map((m) => (
            <li key={m.id} className="flex items-center gap-3 text-sm">
              <PresenceDot
                status={m.live?.status ?? m.presence?.status}
                active={m.live?.isActive ?? m.presence?.isActive}
              />
              <span className="font-medium">{m.user?.name ?? "Member"}</span>
              <span className="text-muted-foreground">{m.workspaceRole}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
