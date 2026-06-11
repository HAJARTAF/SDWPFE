import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiClientError } from "@/lib/api";
import { notify } from "@/lib/feedback";

export const Route = createFileRoute("/careers/$jobId")({
  head: () => ({ meta: [{ title: "Apply — Careers" }] }),
  component: CareersApplyPage,
});

type PublicJobResponse = {
  job: {
    id: string;
    title: string;
    description?: string;
    location?: string;
    employmentType?: string;
    salaryRange?: string;
    departmentName?: string;
  };
  company: { name: string; workspaceName?: string };
};

function CareersApplyPage() {
  const { jobId } = Route.useParams();
  const [data, setData] = useState<PublicJobResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [cv, setCv] = useState<File | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await api.careers.getJob(jobId);
        if (!cancelled) setData(res);
      } catch (e) {
        if (!cancelled) notify.error(formatError(e, "Job not found"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  function formatError(err: unknown, fallback: string) {
    return err instanceof ApiClientError ? err.message : fallback;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      notify.warning("Full name and email are required");
      return;
    }
    setSubmitting(true);
    try {
      await api.careers.apply(jobId, {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        coverLetter: coverLetter.trim(),
        cv,
      });
      setSubmitted(true);
      notify.success("Application submitted");
    } catch (err) {
      notify.error(formatError(err, "Could not submit application"));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-lg p-8 text-center text-muted-foreground">Loading…</div>;
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-semibold">Job not found</h1>
        <p className="mt-2 text-muted-foreground">This position may have been closed.</p>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center space-y-2">
        <h1 className="text-xl font-semibold">Thank you</h1>
        <p className="text-muted-foreground">
          Your application for {data.job.title} at {data.company.name} was received.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl p-6 space-y-6">
      <header className="space-y-1 border-b pb-4">
        <p className="text-sm text-muted-foreground">{data.company.name}</p>
        <h1 className="text-2xl font-semibold">{data.job.title}</h1>
        <p className="text-sm text-muted-foreground">
          {[data.job.location, data.job.departmentName, data.job.employmentType]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {data.job.salaryRange ? <p className="text-sm">{data.job.salaryRange}</p> : null}
      </header>

      {data.job.description ? (
        <section className="prose prose-sm max-w-none whitespace-pre-wrap text-sm">
          {data.job.description}
        </section>
      ) : null}

      <form onSubmit={submit} className="space-y-4 rounded-lg border p-4">
        <h2 className="font-medium">Apply</h2>
        <div className="space-y-2">
          <Label htmlFor="fullName">Full name</Label>
          <Input
            id="fullName"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone</Label>
          <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="cv">CV / Resume</Label>
          <Input
            id="cv"
            type="file"
            accept=".pdf,.doc,.docx"
            onChange={(e) => setCv(e.target.files?.[0] ?? null)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="cover">Cover letter</Label>
          <Textarea
            id="cover"
            rows={4}
            value={coverLetter}
            onChange={(e) => setCoverLetter(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Submitting…" : "Submit application"}
        </Button>
      </form>
    </div>
  );
}
