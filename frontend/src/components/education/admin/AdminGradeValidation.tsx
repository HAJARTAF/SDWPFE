import { useCallback, useEffect, useState } from "react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api, type PendingGradeRow } from "@/lib/api";
import { useAdminEducation } from "@/modules/education/admin/useAdminEducation";
import { format } from "date-fns";

export function AdminGradeValidation({ workspaceId }: { workspaceId?: string }) {
  const { isOffline, refresh } = useAdminEducation(workspaceId);
  const [grades, setGrades] = useState<PendingGradeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!workspaceId || isOffline) {
      setGrades([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.adminEducation.pendingGrades(workspaceId);
      setGrades(res.grades);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, isOffline]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(gradeId: string, action: "approve" | "reject") {
    if (!workspaceId) return;
    setBusy(true);
    try {
      await api.adminEducation.validateGrade(workspaceId, gradeId, { action, validatorNote: note });
      setNote("");
      await load();
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Grade validation</h1>
        <p className="text-sm text-muted-foreground">
          Review teacher submissions — approved grades become visible to students.
        </p>
      </div>

      <Panel title="Pending validation" subtitle={`${grades.length} awaiting review`}>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : grades.length === 0 ? (
          <p className="text-sm text-muted-foreground">No grades pending validation.</p>
        ) : (
          <ul className="divide-y divide-border">
            {grades.map((g) => (
              <li key={g.id} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{g.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {g.studentName} · {g.className} · {g.subject}
                    </p>
                    <p className="mt-1 text-lg font-semibold">
                      {g.grade} / {g.maxGrade}
                    </p>
                    {g.teacherComment ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Teacher: {g.teacherComment}
                      </p>
                    ) : null}
                    {g.submittedForValidationAt ? (
                      <p className="text-xs text-muted-foreground">
                        Submitted {format(new Date(g.submittedForValidationAt), "PPp")}
                      </p>
                    ) : null}
                  </div>
                  <Badge variant="outline">{g.validationStatus}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Input
                    className="max-w-xs"
                    placeholder="Comment (optional)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <Button size="sm" disabled={busy} onClick={() => void act(g.id, "approve")}>
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => void act(g.id, "reject")}
                  >
                    Reject
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
