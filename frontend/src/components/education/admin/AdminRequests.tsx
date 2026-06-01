import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateEducationHubs } from "@/modules/education/educationSync";
import { format } from "date-fns";
import { toast } from "sonner";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { api, ApiClientError, type EducationRequestRow } from "@/lib/api";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-800",
  under_review: "bg-blue-500/15 text-blue-800",
  approved: "bg-emerald-500/15 text-emerald-800",
  declined: "bg-rose-500/15 text-rose-800",
};

export function AdminRequests({ workspaceId }: { workspaceId?: string }) {
  const [requests, setRequests] = useState<EducationRequestRow[]>([]);
  const [selected, setSelected] = useState<EducationRequestRow | null>(null);
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const load = useCallback(async () => {
    if (!workspaceId) return;
    const res = await api.adminEducation.requests(workspaceId, filter || undefined);
    setRequests(
      res.requests.map((r) => ({
        ...r,
        id: r.id || String((r as EducationRequestRow & { _id?: string })._id ?? ""),
      })),
    );
  }, [workspaceId, filter]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 25_000);
    return () => clearInterval(timer);
  }, [load]);

  async function review(status: "approved" | "declined" | "under_review") {
    if (!workspaceId || !selected) return;
    const requestId = selected.id;
    if (!requestId) {
      setError("Invalid request — refresh the page and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { request } = await api.adminEducation.reviewRequest(workspaceId, requestId, {
        status,
        reviewerNote: note,
      });
      const labels = {
        approved: "Approved",
        declined: "Declined",
        under_review: "Marked under review",
      };
      toast.success(labels[status]);
      setSelected(request);
      setNote(request.reviewerNote ?? "");
      await load();
      await invalidateEducationHubs(queryClient, workspaceId);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not update this request.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Requests inbox</h1>
        <p className="text-sm text-muted-foreground">
          Absence justifications, leave, and reservations from professors, staff, and students —
          approve or decline
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {["", "pending", "under_review", "approved", "declined"].map((s) => (
          <Button
            key={s || "all"}
            variant={filter === s ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(s)}
          >
            {s || "All"}
          </Button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Panel title="Incoming" subtitle={`${requests.length} request(s)`}>
          <ul className="divide-y divide-border max-h-[520px] overflow-y-auto">
            {requests.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className={cn(
                    "w-full px-2 py-3 text-left text-sm transition-colors hover:bg-muted/50",
                    selected?.id === r.id && "bg-muted",
                  )}
                  onClick={() => {
                    setSelected(r);
                    setNote(r.reviewerNote ?? "");
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{r.title}</span>
                    <Badge className={STATUS_STYLE[r.status]}>{r.status.replace("_", " ")}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {r.requesterName} · {r.requestType} · {format(new Date(r.createdAt), "MMM d")}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Review" subtitle={selected ? selected.title : "Select a request"}>
          {selected ? (
            <div className="space-y-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Status</span>
                <Badge className={STATUS_STYLE[selected.status]}>
                  {selected.status.replace("_", " ")}
                </Badge>
              </div>
              <p>
                <strong>From:</strong> {selected.requesterName} ({selected.requesterRole})
              </p>
              <p>{selected.description}</p>
              {selected.dateFrom && (
                <p className="text-muted-foreground">
                  Dates: {format(new Date(selected.dateFrom), "PP")}
                  {selected.dateTo ? ` – ${format(new Date(selected.dateTo), "PP")}` : ""}
                </p>
              )}
              <textarea
                className="min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                placeholder="Note to requester (optional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              {error ? (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy} onClick={() => void review("under_review")}>
                  Under review
                </Button>
                <Button size="sm" disabled={busy} onClick={() => void review("approved")}>
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => void review("declined")}
                >
                  Decline
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">Click a request to review it.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
