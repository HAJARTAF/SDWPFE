import { useCallback, useEffect, useState } from "react";
import { Calendar, Clock, ExternalLink, MapPin, Users, Video } from "lucide-react";
import {
  api,
  ApiClientError,
  type StartupMeeting,
  type StartupProject,
  type StartupTeam,
} from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { toast } from "sonner";

type WorkspaceMember = {
  id: string;
  workspaceRole: string;
  user: { id: string; name: string; email: string };
};

function formatMeetingWhen(m: StartupMeeting) {
  if (!m.scheduledAt) return "Time not set";
  const start = new Date(m.scheduledAt);
  const end = m.endsAt ? new Date(m.endsAt) : null;
  const datePart = start.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const timeStart = start.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (end) {
    const timeEnd = end.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${datePart} · ${timeStart} – ${timeEnd}`;
  }
  return `${datePart} · ${timeStart}`;
}

function defaultDatetimeLocal() {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function StartupMeetings({ workspaceId }: { workspaceId: string }) {
  const [meetings, setMeetings] = useState<StartupMeeting[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [projects, setProjects] = useState<StartupProject[]>([]);
  const [teams, setTeams] = useState<StartupTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [meetingType, setMeetingType] = useState<"online" | "physical">("online");
  const [scheduledAt, setScheduledAt] = useState(defaultDatetimeLocal);
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [location, setLocation] = useState("");
  const [agenda, setAgenda] = useState("");
  const [participantIds, setParticipantIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ meetings: m }, { members: roster }, { projects: p }, { teams: t }] =
        await Promise.all([
          api.startup.listMeetings(workspaceId),
          api.workspaces.listMembers(workspaceId),
          api.startup.listProjects(workspaceId),
          api.startup.listTeams(workspaceId),
        ]);
      setMeetings(m);
      setMembers(roster);
      setProjects(p);
      setTeams(t);
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not load meetings";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  function toggleParticipant(userId: string) {
    setParticipantIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Meeting title is required");
      return;
    }
    if (!scheduledAt) {
      toast.error("Date and time are required");
      return;
    }
    setSaving(true);
    try {
      await api.startup.createMeeting(workspaceId, {
        title: title.trim(),
        projectId: projectId || undefined,
        teamId: teamId || undefined,
        meetingType,
        scheduledAt,
        durationMinutes: Number(durationMinutes) || 60,
        location: meetingType === "physical" ? location.trim() : undefined,
        agenda: agenda.trim(),
        participants: participantIds,
      });
      toast.success("Meeting scheduled — participants notified");
      setTitle("");
      setProjectId("");
      setTeamId("");
      setMeetingType("online");
      setScheduledAt(defaultDatetimeLocal());
      setDurationMinutes("60");
      setLocation("");
      setAgenda("");
      setParticipantIds([]);
      await load();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Could not schedule meeting";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Operations"
        title="Meetings"
        description="Schedule online or in-person meetings linked to projects and teams."
      />

      <Panel title="Schedule a meeting">
        <form onSubmit={handleCreate} className="space-y-4 max-w-xl">
          <div className="space-y-2">
            <Label htmlFor="startup-meeting-title">Title</Label>
            <Input
              id="startup-meeting-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Sprint planning, client review"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="startup-meeting-project">Project</Label>
              <select
                id="startup-meeting-project"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <option value="">Optional</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="startup-meeting-team">Team</Label>
              <select
                id="startup-meeting-team"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
              >
                <option value="">Optional</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Meeting type</Label>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="meeting-type"
                  checked={meetingType === "online"}
                  onChange={() => setMeetingType("online")}
                />
                Online (link generated automatically)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="meeting-type"
                  checked={meetingType === "physical"}
                  onChange={() => setMeetingType("physical")}
                />
                In person
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="startup-meeting-when">Date & time</Label>
              <Input
                id="startup-meeting-when"
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="startup-meeting-duration">Duration (minutes)</Label>
              <Input
                id="startup-meeting-duration"
                type="number"
                min={15}
                max={480}
                step={15}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </div>
          </div>

          {meetingType === "physical" ? (
            <div className="space-y-2">
              <Label htmlFor="startup-meeting-location">Location</Label>
              <Input
                id="startup-meeting-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Room, address, or venue"
              />
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="startup-meeting-agenda">Agenda</Label>
            <Textarea
              id="startup-meeting-agenda"
              rows={3}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="Topics, goals, and prep for attendees…"
            />
          </div>

          <div className="space-y-2">
            <Label>Participants</Label>
            {members.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No workspace members yet. Invite your team from workspace settings.
              </p>
            ) : (
              <ul className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-3">
                {members.map((m) => (
                  <li key={m.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      id={`startup-attendee-${m.user.id}`}
                      className="h-4 w-4 rounded border"
                      checked={participantIds.includes(m.user.id)}
                      onChange={() => toggleParticipant(m.user.id)}
                    />
                    <label
                      htmlFor={`startup-attendee-${m.user.id}`}
                      className="flex-1 cursor-pointer"
                    >
                      <span className="font-medium">{m.user.name}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {m.workspaceRole}
                        {m.user.email ? ` · ${m.user.email}` : ""}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Button type="submit" disabled={saving}>
            {saving ? "Scheduling…" : "Schedule"}
          </Button>
        </form>
      </Panel>

      {meetings.length === 0 ? (
        <StartupEmpty message="No meetings recorded." />
      ) : (
        <ul className="space-y-3">
          {meetings.map((m) => (
            <Panel key={m.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-base font-semibold">{m.title}</h3>
                <div className="flex items-center gap-2">
                  {m.meetingType ? (
                    <Badge variant="secondary" className="capitalize">
                      {m.meetingType}
                    </Badge>
                  ) : null}
                  {m.createdByName ? (
                    <span className="text-xs text-muted-foreground">
                      Created by {m.createdByName}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 shrink-0" />
                  <span>{formatMeetingWhen(m)}</span>
                  {m.durationMinutes ? (
                    <Badge variant="secondary" className="text-[10px]">
                      {m.durationMinutes} min
                    </Badge>
                  ) : null}
                </div>

                {m.meetingLink ? (
                  <div className="flex items-center gap-2">
                    <Video className="h-4 w-4 shrink-0" />
                    <a
                      href={m.meetingLink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline inline-flex items-center gap-1"
                    >
                      Join meeting
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ) : null}

                {m.location ? (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span>{m.location}</span>
                  </div>
                ) : null}

                {(m.participantsDetail?.length ?? m.participantNames?.length) ? (
                  <div className="flex items-start gap-2">
                    <Users className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-medium text-foreground">Participants</p>
                      <ul className="mt-1 flex flex-wrap gap-1.5">
                        {(m.participantsDetail ?? []).map((p) => (
                          <Badge key={p.id} variant="outline" className="font-normal">
                            {p.name}
                          </Badge>
                        ))}
                        {!m.participantsDetail?.length &&
                          m.participantNames?.map((name, i) => (
                            <Badge key={i} variant="outline" className="font-normal">
                              {name}
                            </Badge>
                          ))}
                      </ul>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 shrink-0" />
                    <span>No participants listed</span>
                  </div>
                )}

                {m.agenda ? (
                  <div className="flex items-start gap-2 border-t pt-2">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                    <p className="whitespace-pre-wrap text-foreground/90">{m.agenda}</p>
                  </div>
                ) : null}
              </div>
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
