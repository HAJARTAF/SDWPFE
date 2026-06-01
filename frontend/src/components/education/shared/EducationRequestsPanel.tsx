import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateEducationHubs } from "@/modules/education/educationSync";
import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api, type EducationRequestRow } from "@/lib/api";

type ApiRole = "student" | "teacher";

export function EducationRequestsPanel({
  workspaceId,
  role,
}: {
  workspaceId?: string;
  role: ApiRole;
}) {
  const [requests, setRequests] = useState<EducationRequestRow[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [requestType, setRequestType] = useState("absence");
  const [dateFrom, setDateFrom] = useState("");
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();

  const apiNs = role === "student" ? api.studentEducation : api.teacherEducation;

  const load = useCallback(async () => {
    if (!workspaceId) return;
    const res = await apiNs.requests(workspaceId);
    setRequests(res.requests);
  }, [workspaceId, apiNs]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || !title.trim()) return;
    setSaving(true);
    try {
      await apiNs.createRequest(workspaceId, {
        title: title.trim(),
        description,
        requestType,
        dateFrom: dateFrom || undefined,
      });
      setTitle("");
      setDescription("");
      await load();
      await invalidateEducationHubs(qc, workspaceId);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My requests</h1>
        <p className="text-sm text-muted-foreground">
          Submit absence justifications, leave, or reservations — the department will approve or
          decline
        </p>
      </div>

      <Panel title="New request" subtitle="Sent to department head">
        <form className="space-y-3 max-w-xl" onSubmit={submit}>
          <Input
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={requestType}
            onChange={(e) => setRequestType(e.target.value)}
          >
            <option value="absence">Absence justification</option>
            <option value="leave">Leave</option>
            <option value="reservation">Room / resource reservation</option>
            <option value="schedule">Schedule change</option>
            <option value="other">Other</option>
          </select>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <textarea
            className="min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="Explain your request…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Button type="submit" disabled={saving}>
            {saving ? "Sending…" : "Submit request"}
          </Button>
        </form>
      </Panel>

      <Panel title="Status" subtitle="Updates appear here and in notifications">
        {requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No requests yet.</p>
        ) : (
          <ul className="space-y-2">
            {requests.map((r) => (
              <li key={r.id} className="rounded-lg border border-border/60 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{r.title}</span>
                  <Badge variant="outline">{r.status.replace("_", " ")}</Badge>
                </div>
                <p className="mt-1 text-muted-foreground">{r.description}</p>
                {r.reviewerNote && (
                  <p className="mt-2 text-xs text-[var(--sector-primary)]">
                    Office: {r.reviewerNote}
                  </p>
                )}
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {format(new Date(r.createdAt), "PPp")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
