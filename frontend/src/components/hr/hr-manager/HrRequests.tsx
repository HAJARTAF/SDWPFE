import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiClientError, type HrRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import { toast } from "sonner";

function formatDate(iso?: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

function isOpen(status: string) {
  return status === "pending" || status === "in_review";
}

export function HrRequests({ workspaceId }: { workspaceId: string }) {
  const [requests, setRequests] = useState<HrRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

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

  const pending = useMemo(() => requests.filter((r) => isOpen(r.status)), [requests]);
  const history = useMemo(() => requests.filter((r) => !isOpen(r.status)), [requests]);

  async function review(id: string, status: "approved" | "rejected" | "in_review") {
    setBusyId(id);
    try {
      const note = (responses[id] ?? "").trim();
      await api.hr.reviewRequest(workspaceId, id, {
        status,
        hrResponse:
          note ||
          (status === "approved"
            ? "Approved."
            : status === "rejected"
              ? "Not approved."
              : "Under review."),
      });
      toast.success(status === "approved" ? "Request approved" : "Request updated");
      setResponses((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      await load();
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not update request";
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="Request center"
        description="Review employee requests. All closed requests stay in history."
      />

      <Panel title={`Pending (${pending.length})`}>
        {pending.length === 0 ? (
          <HrEmpty message="No pending requests." />
        ) : (
          <ul className="space-y-4">
            {pending.map((r) => (
              <li key={r.id} className="rounded-lg border border-border p-4 text-sm space-y-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-medium">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.employeeName} · {r.requestType} · {r.priority} · {formatDate(r.createdAt)}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-amber-700 dark:text-amber-400 capitalize">
                    {r.status.replace("_", " ")}
                  </span>
                </div>
                {r.description ? <p>{r.description}</p> : null}
                <div className="space-y-2 pt-1">
                  <Label htmlFor={`hr-response-${r.id}`}>HR response</Label>
                  <Textarea
                    id={`hr-response-${r.id}`}
                    rows={2}
                    placeholder="Message to employee…"
                    value={responses[r.id] ?? ""}
                    onChange={(ev) =>
                      setResponses((prev) => ({ ...prev, [r.id]: ev.target.value }))
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={busyId === r.id}
                      onClick={() => review(r.id, "approved")}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === r.id}
                      onClick={() => review(r.id, "rejected")}
                    >
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === r.id}
                      onClick={() => review(r.id, "in_review")}
                    >
                      Mark in review
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={`History (${history.length})`}>
        {history.length === 0 ? (
          <HrEmpty message="No closed requests yet. Approved and rejected requests appear here." />
        ) : (
          <ul className="space-y-3">
            {history.map((r) => (
              <li key={r.id} className="rounded-lg border border-border p-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-medium">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.employeeName} · {r.requestType} · Submitted {formatDate(r.createdAt)}
                      {r.reviewedAt ? ` · Reviewed ${formatDate(r.reviewedAt)}` : ""}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium capitalize ${
                      r.status === "approved"
                        ? "text-emerald-700 dark:text-emerald-400"
                        : r.status === "rejected"
                          ? "text-red-700 dark:text-red-400"
                          : "text-muted-foreground"
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
                {r.description ? (
                  <p className="mt-2 text-muted-foreground">{r.description}</p>
                ) : null}
                {r.hrResponse ? (
                  <p className="mt-2 rounded-md bg-muted/40 p-2 text-xs">
                    <span className="font-medium">HR: </span>
                    {r.hrResponse}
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
