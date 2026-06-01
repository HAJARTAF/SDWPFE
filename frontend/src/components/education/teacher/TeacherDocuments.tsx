import { useState } from "react";
import { format } from "date-fns";
import { FileText, Upload } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { api, ApiClientError } from "@/lib/api";
import { CourseSelect } from "./CourseSelect";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ""));
    r.onerror = () => reject(new Error("read failed"));
    r.readAsDataURL(file);
  });
}

export function TeacherDocuments({ workspaceId }: { workspaceId?: string }) {
  const { hub, teachingCourses, canManageAllCourses, isLoading, isOffline, refresh } =
    useTeacherEducation(workspaceId);
  const defaultCourse = teachingCourses[0] ?? "General";
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [course, setCourse] = useState(defaultCourse);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!workspaceId) {
      setError("Missing workspace id — refresh the page and try again.");
      return;
    }
    if (isOffline) {
      setError("You appear to be offline. Reconnect and try again.");
      return;
    }
    if (!title.trim()) {
      setError("Please add a title before publishing.");
      return;
    }
    setUploading(true);
    try {
      let dataUrl: string | undefined;
      let mimeType: string | undefined;
      if (file) {
        dataUrl = await readFileAsDataUrl(file);
        mimeType = file.type || "application/octet-stream";
      }
      await api.teacherEducation.uploadDocument(workspaceId, {
        title: title.trim(),
        description: description.trim(),
        course,
        mimeType,
        dataUrl,
      });
      setTitle("");
      setDescription("");
      setFile(null);
      await refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const details = err.details;
        if (details && typeof details === "object" && !Array.isArray(details)) {
          const parts = Object.entries(details as Record<string, string>).map(
            ([k, v]) => `${k}: ${v}`,
          );
          setError(parts.length ? `${err.message} (${parts.join("; ")})` : err.message);
        } else {
          setError(err.message);
        }
      } else {
        setError(err instanceof Error ? err.message : "Failed to publish document.");
      }
    } finally {
      setUploading(false);
    }
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading resources…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Resources & documents</h1>
        <p className="text-sm text-muted-foreground">
          Upload class materials — distributed to every student in this workspace
        </p>
      </div>

      <Panel
        title="Upload"
        subtitle="Title, optional comment, and file upload"
      >
        <form className="space-y-3 max-w-xl" onSubmit={handleUpload}>
          <Input
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            disabled={isOffline}
          />
          <CourseSelect
            courses={teachingCourses}
            value={course}
            onChange={setCourse}
            disabled={isOffline}
            allowFreeText={canManageAllCourses}
          />
          <textarea
            className="min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="Description / commentary for students and parents"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isOffline}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="file"
              className="max-w-xs"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              disabled={isOffline}
            />
            <Button type="submit" disabled={isOffline || uploading || !title.trim()}>
              <Upload className="mr-2 h-4 w-4" />
              {uploading ? "Uploading…" : "Publish to class"}
            </Button>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </form>
      </Panel>

      <Panel title="Class library" subtitle={`${hub.documents.length} files`}>
        {hub.documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {hub.documents.map((doc) => (
              <li key={doc.id} className="flex items-start justify-between gap-4 py-3">
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                    style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
                  >
                    <FileText className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium">{doc.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {(doc as { description?: string }).description}
                      {(doc as { description?: string }).description ? " · " : ""}
                      {doc.category ?? doc.kind ?? "Resource"}
                      {doc.uploadedBy ? ` · ${doc.uploadedBy}` : ""}
                      {doc.createdAt ? ` · ${format(new Date(doc.createdAt), "MMM d")}` : ""}
                    </p>
                  </div>
                </div>
                {doc.mimeType?.includes("pdf") || (doc as { url?: string }).url ? (
                  <Button variant="ghost" size="sm" asChild>
                    <a
                      href={(doc as { url?: string }).url ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      download
                    >
                      Open
                    </a>
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
