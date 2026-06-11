import { useCallback, useEffect, useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { api, ApiClientError, type HrCandidate, type HrRecruitment } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import { notify } from "@/lib/feedback";

const STAGES = [
  "applied",
  "reviewing",
  "interview",
  "final_review",
  "accepted",
  "rejected",
] as const;

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

export function HrRecruitment({ workspaceId }: { workspaceId: string }) {
  const [jobs, setJobs] = useState<HrRecruitment[]>([]);
  const [candidates, setCandidates] = useState<HrCandidate[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [selectedJob, setSelectedJob] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ recruitments }, { candidates: c }] = await Promise.all([
        api.hr.listRecruitment(workspaceId),
        api.hr.listCandidates(workspaceId),
      ]);
      setJobs(recruitments);
      setCandidates(c);
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not load recruitment");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredCandidates = useMemo(
    () => (selectedJob ? candidates.filter((c) => c.recruitmentId === selectedJob) : candidates),
    [candidates, selectedJob],
  );

  async function addJob(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await api.hr.createRecruitment(workspaceId, {
        title: title.trim(),
        description: description.trim(),
        location: location.trim(),
      });
      notify.success("Job offer created");
      setTitle("");
      setDescription("");
      setLocation("");
      await load();
    } catch (err) {
      notify.error(err instanceof ApiClientError ? err.message : "Could not create job");
    } finally {
      setBusy(false);
    }
  }

  async function closeJob(jobId: string) {
    try {
      await api.hr.deleteRecruitment(workspaceId, jobId);
      notify.success("Job offer closed");
      if (selectedJob === jobId) setSelectedJob("");
      await load();
    } catch (err) {
      notify.error(err instanceof ApiClientError ? err.message : "Could not close job");
    }
  }

  async function updateCandidateStage(candidateId: string, stage: string) {
    try {
      await api.hr.updateCandidate(workspaceId, candidateId, { stage });
      notify.success("Candidate updated");
      await load();
    } catch (err) {
      notify.error(err instanceof ApiClientError ? err.message : "Could not update candidate");
    }
  }

  async function scheduleInterview(candidateId: string, interviewAt: string, notes: string) {
    try {
      await api.hr.updateCandidate(workspaceId, candidateId, {
        interviewAt,
        interviewNotes: notes,
        stage: "interview",
      });
      notify.success("Interview scheduled");
      await load();
    } catch (err) {
      notify.error(err instanceof ApiClientError ? err.message : "Could not schedule interview");
    }
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="Recruitment"
        description="Manage job offers, public application links, and candidates."
      />

      <Panel title="New job offer">
        <form onSubmit={addJob} className="space-y-3 max-w-xl">
          <div className="space-y-1">
            <Label htmlFor="job-title">Title</Label>
            <Input
              id="job-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="job-location">Location</Label>
            <Input
              id="job-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="job-desc">Description</Label>
            <Textarea
              id="job-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create job offer"}
          </Button>
        </form>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Job offers">
          {jobs.length === 0 ? (
            <HrEmpty message="No job postings yet." />
          ) : (
            <ul className="space-y-3 text-sm">
              {jobs.map((j) => (
                <li key={j.id} className="rounded border p-3 space-y-2">
                  <button
                    type="button"
                    className="font-medium text-left hover:underline"
                    onClick={() => setSelectedJob(j.id)}
                  >
                    {j.title}
                  </button>
                  <p className="text-muted-foreground">{j.status ?? "open"}</p>
                  {j.publicApplicationUrl ? (
                    <p className="text-xs break-all">
                      Public link:{" "}
                      <a
                        className="text-primary underline"
                        href={j.publicApplicationUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {j.publicApplicationUrl}
                      </a>
                    </p>
                  ) : null}
                  {j.status === "open" ? (
                    <Button size="sm" variant="outline" onClick={() => closeJob(j.id)}>
                      Close offer
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Candidates">
          {filteredCandidates.length === 0 ? (
            <HrEmpty message="No candidates yet." />
          ) : (
            <ul className="space-y-4 text-sm">
              {filteredCandidates.map((c) => (
                <CandidateRow
                  key={c.id}
                  candidate={c}
                  onStage={(stage) => updateCandidateStage(c.id, stage)}
                  onSchedule={(at, notes) => scheduleInterview(c.id, at, notes)}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function CandidateRow({
  candidate,
  onStage,
  onSchedule,
}: {
  candidate: HrCandidate;
  onStage: (stage: string) => void;
  onSchedule: (at: string, notes: string) => void;
}) {
  const [interviewAt, setInterviewAt] = useState(
    candidate.interviewAt ? candidate.interviewAt.slice(0, 16) : "",
  );
  const [notes, setNotes] = useState(candidate.notes ?? "");

  const resumeHref = candidate.resumeUrl
    ? candidate.resumeUrl.startsWith("http")
      ? candidate.resumeUrl
      : `${API_URL}${candidate.resumeUrl}`
    : null;

  return (
    <li className="rounded border p-3 space-y-2">
      <div className="flex justify-between gap-2">
        <div>
          <p className="font-medium">{candidate.fullName}</p>
          {candidate.email ? <p className="text-muted-foreground">{candidate.email}</p> : null}
          {candidate.phone ? (
            <p className="text-muted-foreground text-xs">{candidate.phone}</p>
          ) : null}
        </div>
        <select
          className="h-8 rounded border px-2 text-xs"
          value={candidate.stage}
          onChange={(e) => onStage(e.target.value)}
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {resumeHref ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" asChild>
            <a href={resumeHref} target="_blank" rel="noopener noreferrer">
              <FileText className="mr-1.5 h-3.5 w-3.5" />
              View CV / resume
            </a>
          </Button>
          <a href={resumeHref} download className="text-xs text-primary underline">
            Download
          </a>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No CV uploaded</p>
      )}

      {candidate.coverLetter ? (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
            Cover letter
          </summary>
          <p className="mt-2 whitespace-pre-wrap rounded-md bg-muted/40 p-2">
            {candidate.coverLetter}
          </p>
        </details>
      ) : null}

      <div className="flex flex-wrap gap-2 items-end">
        <Input
          type="datetime-local"
          className="h-8 text-xs max-w-[200px]"
          value={interviewAt}
          onChange={(e) => setInterviewAt(e.target.value)}
        />
        <Input
          placeholder="Interview notes"
          className="h-8 text-xs flex-1 min-w-[120px]"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={!interviewAt}
          onClick={() => onSchedule(interviewAt, notes)}
        >
          Schedule
        </Button>
      </div>
    </li>
  );
}
