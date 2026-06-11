import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiClientError, type HrRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import { toast } from "sonner";

const REQUEST_TYPES = [
  { value: "complaint", label: "Complaint" },
  { value: "salary_advance", label: "Salary advance" },
  { value: "document", label: "Document" },
  { value: "remote_work", label: "Remote work" },
  { value: "equipment", label: "Equipment" },
  { value: "schedule_change", label: "Schedule change" },
  { value: "reimbursement", label: "Reimbursement" },
  { value: "other", label: "Other" },
] as const;

function formatDate(iso?: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

function isOpen(status: string) {
  return status === "pending" || status === "in_review";
}

export function EmployeeRequests({ workspaceId }: { workspaceId: string }) {
  const [requests, setRequests] = useState<HrRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [requestType, setRequestType] = useState<string>("other");
  const [priority, setPriority] = useState("medium");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { requests: rows } = await api.hr.listRequests(workspaceId);
      setRequests(rows);
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not load requests";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const openRequests = useMemo(() => requests.filter((r) => isOpen(r.status)), [requests]);
  const historyRequests = useMemo(() => requests.filter((r) => !isOpen(r.status)), [requests]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    setSaving(true);
    try {
      await api.hr.createRequest(workspaceId, {
        title: title.trim(),
        description: description.trim(),
        requestType,
        priority,
      });
      toast.success("Request submitted to HR");
      setTitle("");
      setDescription("");
      setRequestType("other");
      setPriority("medium");
      await load();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Could not submit request";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="My requests"
        description="Submit HR requests and view your full request history."
      />

      <Panel title="New request">
        <form onSubmit={submit} className="space-y-3 max-w-lg">
          <div className="space-y-1">
            <Label htmlFor="req-type">Type</Label>
            <select
              id="req-type"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={requestType}
              onChange={(ev) => setRequestType(ev.target.value)}
            >
              {REQUEST_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="req-title">Title</Label>
            <Input
              id="req-title"
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
              placeholder="Short summary"
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="req-desc">Details</Label>
            <Textarea
              id="req-desc"
              rows={3}
              value={description}
              onChange={(ev) => setDescription(ev.target.value)}
              placeholder="Describe your request…"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="req-priority">Priority</Label>
            <select
              id="req-priority"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={priority}
              onChange={(ev) => setPriority(ev.target.value)}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? "Submitting…" : "Submit request"}
          </Button>
        </form>
      </Panel>

      <Panel title="Open requests">
        {openRequests.length === 0 ? (
          <HrEmpty message="No open requests." />
        ) : (
          <RequestList items={openRequests} />
        )}
      </Panel>

      <Panel title="Request history">
        {historyRequests.length === 0 ? (
          <HrEmpty message="No closed requests yet." />
        ) : (
          <RequestList items={historyRequests} showReview />
        )}
      </Panel>
    </div>
  );
}

function RequestList({ items, showReview }: { items: HrRequest[]; showReview?: boolean }) {
  return (
    <ul className="space-y-3">
      {items.map((r) => (
        <li key={r.id} className="rounded-lg border border-border p-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <span className="font-medium">{r.title}</span>
            <StatusBadge status={r.status} />
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {r.requestType} · {r.priority} · Submitted {formatDate(r.createdAt)}
          </p>
          {r.description ? <p className="mt-2">{r.description}</p> : null}
          {showReview && r.hrResponse ? (
            <p className="mt-2 rounded-md bg-muted/50 p-2 text-xs">
              <span className="font-medium">HR response: </span>
              {r.hrResponse}
              {r.reviewedAt ? (
                <span className="block text-muted-foreground mt-1">
                  Reviewed {formatDate(r.reviewedAt)}
                </span>
              ) : null}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "approved"
      ? "text-emerald-700 dark:text-emerald-400"
      : status === "rejected"
        ? "text-red-700 dark:text-red-400"
        : status === "cancelled"
          ? "text-muted-foreground"
          : "text-amber-700 dark:text-amber-400";
  return (
    <span className={`text-xs font-medium capitalize ${tone}`}>{status.replace("_", " ")}</span>
  );
}
