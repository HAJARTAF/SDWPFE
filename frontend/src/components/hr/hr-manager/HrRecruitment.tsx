import { useCallback, useEffect, useState } from "react";
import { api, type HrRecruitment, type HrCandidate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";

export function HrRecruitment({ workspaceId }: { workspaceId: string }) {
  const [jobs, setJobs] = useState<HrRecruitment[]>([]);
  const [candidates, setCandidates] = useState<HrCandidate[]>([]);
  const [title, setTitle] = useState("");
  const [selectedJob, setSelectedJob] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ recruitments }, { candidates: c }] = await Promise.all([
        api.hr.listRecruitment(workspaceId),
        api.hr.listCandidates(workspaceId),
      ]);
      setJobs(recruitments);
      setCandidates(c);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function addJob(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await api.hr.createRecruitment(workspaceId, { title: title.trim() });
    setTitle("");
    await load();
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader title="Recruitment" description="Open roles and candidate pipeline." />
      <Panel title="New job posting">
        <form onSubmit={addJob} className="flex gap-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Job title" />
          <Button type="submit">Post</Button>
        </form>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Open positions">
          {jobs.length === 0 ? (
            <HrEmpty message="No job postings yet." />
          ) : (
            <ul className="space-y-2 text-sm">
              {jobs.map((j) => (
                <li key={j.id}>
                  <button
                    type="button"
                    className="text-left hover:underline"
                    onClick={() => setSelectedJob(j.id)}
                  >
                    {j.title} · {j.status}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Candidates">
          {candidates.length === 0 ? (
            <HrEmpty message="No candidates yet." />
          ) : (
            <ul className="space-y-2 text-sm">
              {candidates
                .filter((c) => !selectedJob || true)
                .map((c) => (
                  <li key={c.id} className="flex justify-between">
                    <span>{c.fullName}</span>
                    <span className="text-muted-foreground">{c.stage}</span>
                  </li>
                ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
