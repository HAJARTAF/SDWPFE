import { useCallback, useEffect, useState } from "react";
import { api, ApiClientError, type HrEmployee, type HrMeeting } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import { toast } from "sonner";

export function HrMeetings({ workspaceId }: { workspaceId: string }) {
  const [meetings, setMeetings] = useState<HrMeeting[]>([]);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [comment, setComment] = useState("");
  const [attendeeUserIds, setAttendeeUserIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ meetings: m }, { employees: em }] = await Promise.all([
        api.hr.listMeetings(workspaceId),
        api.hr.listEmployees(workspaceId, { forEvaluation: "true" }),
      ]);
      setMeetings(m);
      setEmployees(em);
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

  function toggleAttendee(userId: string) {
    setAttendeeUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !scheduledAt) {
      toast.error("Title and date/time are required");
      return;
    }
    setSaving(true);
    try {
      await api.hr.createMeeting(workspaceId, {
        title: title.trim(),
        scheduledAt,
        description: comment.trim(),
        attendeeUserIds,
      });
      toast.success("Meeting scheduled");
      setTitle("");
      setScheduledAt("");
      setComment("");
      setAttendeeUserIds([]);
      await load();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Could not create meeting";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader title="Meetings" description="Schedule HR and team meetings." />

      <Panel title="Schedule">
        <form onSubmit={create} className="space-y-4 max-w-lg">
          <div className="space-y-2">
            <Label htmlFor="meeting-title">Title</Label>
            <Input
              id="meeting-title"
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
              placeholder="e.g. Quarterly review"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="meeting-when">Date & time</Label>
            <Input
              id="meeting-when"
              type="datetime-local"
              value={scheduledAt}
              onChange={(ev) => setScheduledAt(ev.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="meeting-comment">Comment</Label>
            <Textarea
              id="meeting-comment"
              rows={3}
              value={comment}
              onChange={(ev) => setComment(ev.target.value)}
              placeholder="Agenda, notes, or instructions for attendees…"
            />
          </div>

          <div className="space-y-2">
            <Label>People concerned</Label>
            {employees.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No employees in this workspace yet. Invite members with the Employee role.
              </p>
            ) : (
              <ul className="space-y-2 rounded-md border p-3 max-h-48 overflow-y-auto">
                {employees.map((emp) => (
                  <li key={emp.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      id={`attendee-${emp.id}`}
                      className="h-4 w-4 rounded border"
                      checked={attendeeUserIds.includes(emp.userId)}
                      onChange={() => toggleAttendee(emp.userId)}
                    />
                    <label htmlFor={`attendee-${emp.id}`} className="cursor-pointer flex-1">
                      {emp.fullName}
                      {emp.email ? (
                        <span className="text-muted-foreground"> · {emp.email}</span>
                      ) : null}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Button type="submit" disabled={saving}>
            {saving ? "Creating…" : "Create"}
          </Button>
        </form>
      </Panel>

      <Panel title="Upcoming">
        {meetings.length === 0 ? (
          <HrEmpty message="No meetings scheduled." />
        ) : (
          <ul className="space-y-4 text-sm">
            {meetings.map((m) => (
              <li key={m.id} className="border-b pb-3 last:border-0 last:pb-0">
                <div className="flex justify-between gap-2 font-medium">
                  <span>{m.title}</span>
                  <span className="text-muted-foreground shrink-0">
                    {new Date(m.scheduledAt).toLocaleString()}
                  </span>
                </div>
                {m.description ? (
                  <p className="mt-1 text-muted-foreground">{m.description}</p>
                ) : null}
                {m.attendeeNames && m.attendeeNames.length > 0 ? (
                  <p className="mt-1">
                    <span className="text-muted-foreground">People concerned: </span>
                    {m.attendeeNames.join(", ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
