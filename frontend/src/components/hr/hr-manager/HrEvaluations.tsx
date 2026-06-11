import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiClientError, type HrEvaluation, type HrEmployee } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import { toast } from "sonner";

const CRITERIA = [
  { key: "productivity", label: "Productivity" },
  { key: "communication", label: "Communication" },
  { key: "teamwork", label: "Teamwork" },
  { key: "punctuality", label: "Punctuality" },
  { key: "leadership", label: "Leadership" },
  { key: "creativity", label: "Creativity" },
  { key: "discipline", label: "Discipline" },
] as const;

type CriteriaKey = (typeof CRITERIA)[number]["key"];
type CriteriaScores = Record<CriteriaKey, number>;

const defaultCriteria = (): CriteriaScores => ({
  productivity: 3,
  communication: 3,
  teamwork: 3,
  punctuality: 3,
  leadership: 3,
  creativity: 3,
  discipline: 3,
});

function currentPeriod() {
  return new Date().toISOString().slice(0, 7);
}

export function HrEvaluations({ workspaceId }: { workspaceId: string }) {
  const [evaluations, setEvaluations] = useState<HrEvaluation[]>([]);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<HrEmployee | null>(null);
  const [saving, setSaving] = useState(false);
  const [period, setPeriod] = useState(currentPeriod());
  const [criteria, setCriteria] = useState<CriteriaScores>(defaultCriteria);
  const [comments, setComments] = useState("");
  const [goals, setGoals] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ evaluations: ev }, { employees: em }] = await Promise.all([
        api.hr.listEvaluations(workspaceId),
        api.hr.listEmployees(workspaceId, { forEvaluation: "true" }),
      ]);
      setEvaluations(ev);
      setEmployees(em);
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not load evaluations";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const overallPreview = useMemo(() => {
    const scores = Object.values(criteria);
    return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 20);
  }, [criteria]);

  function openFor(employee: HrEmployee) {
    setSelectedEmployee(employee);
    setPeriod(currentPeriod());
    setCriteria(defaultCriteria());
    setComments("");
    setGoals("");
    setSheetOpen(true);
  }

  async function submitEvaluation() {
    if (!selectedEmployee) return;
    setSaving(true);
    try {
      await api.hr.createEvaluation(workspaceId, {
        employeeId: selectedEmployee.id,
        period,
        criteria,
        comments: comments.trim() || undefined,
        goals: goals.trim() || undefined,
      });
      toast.success(`Evaluation saved for ${selectedEmployee.fullName}`);
      setSheetOpen(false);
      setSelectedEmployee(null);
      await load();
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not create evaluation";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="Performance evaluations"
        description="Score employees and track goals."
      />

      <Panel title="Recent evaluations">
        {evaluations.length === 0 ? (
          <HrEmpty message="No evaluations recorded yet." />
        ) : (
          <ul className="space-y-2 text-sm">
            {evaluations.map((e) => (
              <li key={e.id} className="flex justify-between gap-4">
                <span>
                  <span className="font-medium">{e.employeeName || "Employee"}</span>
                  <span className="text-muted-foreground"> · {e.period || "—"}</span>
                </span>
                <span className="font-medium shrink-0">{e.overallScore ?? "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Start evaluation">
        {employees.length === 0 ? (
          <HrEmpty message="Invite employees to this workspace (Employee role) to evaluate them." />
        ) : (
          <ul className="space-y-2 text-sm">
            {employees.map((e) => (
              <li key={e.id} className="flex justify-between items-center gap-2">
                <span>{e.fullName}</span>
                <Button type="button" variant="outline" size="sm" onClick={() => openFor(e)}>
                  Create evaluation
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>
              {selectedEmployee ? `Evaluate ${selectedEmployee.fullName}` : "New evaluation"}
            </SheetTitle>
          </SheetHeader>

          <div className="mt-6 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="eval-period">Period</Label>
              <Input
                id="eval-period"
                type="month"
                value={period}
                onChange={(ev) => setPeriod(ev.target.value)}
              />
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium">Criteria (1–5)</p>
              {CRITERIA.map(({ key, label }) => (
                <div key={key} className="flex items-center justify-between gap-3">
                  <Label htmlFor={`crit-${key}`} className="text-sm font-normal">
                    {label}
                  </Label>
                  <Input
                    id={`crit-${key}`}
                    type="number"
                    min={1}
                    max={5}
                    step={1}
                    className="w-20"
                    value={criteria[key]}
                    onChange={(ev) => {
                      const n = Number(ev.target.value);
                      if (!Number.isFinite(n)) return;
                      setCriteria((prev) => ({
                        ...prev,
                        [key]: Math.min(5, Math.max(1, Math.round(n))),
                      }));
                    }}
                  />
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Overall score (preview): {overallPreview}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="eval-comments">Comments</Label>
              <Textarea
                id="eval-comments"
                rows={3}
                value={comments}
                onChange={(ev) => setComments(ev.target.value)}
                placeholder="Strengths, areas to improve…"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="eval-goals">Goals for next period</Label>
              <Textarea
                id="eval-goals"
                rows={2}
                value={goals}
                onChange={(ev) => setGoals(ev.target.value)}
                placeholder="Objectives and milestones…"
              />
            </div>
          </div>

          <SheetFooter className="mt-8">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSheetOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="button" onClick={submitEvaluation} disabled={saving || !selectedEmployee}>
              {saving ? "Saving…" : "Save evaluation"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
