import { useCallback, useState } from "react";
import { format } from "date-fns";
import { FileUp, Loader2, Upload } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
import { daysUntil, statusLabel, statusVariant } from "@/modules/education/student/utils";
import { cn } from "@/lib/utils";
import type { StudentEducationAssignment } from "@/modules/education/student/types";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function AssignmentCard({
  assignment,
  workspaceId,
  onSubmitted,
}: {
  assignment: StudentEducationAssignment;
  workspaceId?: string;
  onSubmitted: () => void;
}) {
  const { submitAssignment, isOffline } = useStudentEducation(workspaceId);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const dueIn = daysUntil(assignment.deadline);
  const canSubmit =
    assignment.submissionRequired &&
    (assignment.status === "pending" || assignment.status === "late");

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (!list.length) return;
      setUploading(true);
      setError(null);
      try {
        const normalized = await Promise.all(
          list.map(async (f) => ({
            name: f.name,
            mimeType: f.type,
            dataUrl: await readFileAsDataUrl(f),
          })),
        );
        await submitAssignment(assignment.id, { files: normalized, note });
        onSubmitted();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Upload failed");
      } finally {
        setUploading(false);
      }
    },
    [assignment.id, note, onSubmitted, submitAssignment],
  );

  return (
    <div className="rounded-xl border border-border bg-card p-5 transition-all hover:shadow-md animate-in fade-in slide-in-from-bottom-1">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{assignment.title}</h3>
          <p className="text-xs text-muted-foreground">
            {assignment.course} · {assignment.teacherName}
          </p>
        </div>
        <Badge variant={statusVariant(assignment.status)}>{statusLabel(assignment.status)}</Badge>
      </div>

      {assignment.description && (
        <p className="mt-3 text-sm text-muted-foreground">{assignment.description}</p>
      )}

      <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
        <span>Due {format(new Date(assignment.deadline), "MMM d, yyyy · h:mm a")}</span>
        {dueIn >= 0 && assignment.status === "pending" && (
          <Badge variant="outline">{dueIn === 0 ? "Due today" : `${dueIn}d left`}</Badge>
        )}
        {assignment.grade && (
          <Badge style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}>
            {assignment.grade}/{assignment.maxGrade}
          </Badge>
        )}
      </div>

      {assignment.teacherComment && (
        <p className="mt-2 rounded-md bg-muted/50 p-2 text-xs">{assignment.teacherComment}</p>
      )}

      {canSubmit && (
        <div
          className={cn(
            "mt-4 rounded-lg border-2 border-dashed p-6 text-center transition-colors",
            dragOver
              ? "border-[var(--sector-primary)] bg-[var(--sector-glow)]/40"
              : "border-border",
          )}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void handleFiles(e.dataTransfer.files);
          }}
        >
          <Upload className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">Drop files here or browse</p>
          <p className="text-xs text-muted-foreground">PDF, PNG, JPG, DOC · max 5MB each</p>
          <textarea
            className="mt-3 w-full rounded-md border border-border bg-background px-3 py-2 text-xs"
            placeholder="Optional note to your teacher…"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <label className="mt-3 inline-block">
            <input
              type="file"
              className="hidden"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
              onChange={(e) => e.target.files && void handleFiles(e.target.files)}
            />
            <Button variant="outline" size="sm" disabled={uploading || isOffline} asChild>
              <span>
                {uploading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileUp className="mr-2 h-4 w-4" />
                )}
                {uploading ? "Uploading…" : "Choose files"}
              </span>
            </Button>
          </label>
          {isOffline && (
            <p className="mt-2 text-xs text-amber-600">Connect to your workspace to submit.</p>
          )}
          {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
        </div>
      )}
    </div>
  );
}

export function StudentAssignments({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, refresh } = useStudentEducation(workspaceId);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading assignments…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Assignments</h1>
        <p className="text-sm text-muted-foreground">{hub.assignments.length} coursework items</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {hub.assignments.map((a) => (
          <AssignmentCard
            key={a.id}
            assignment={a}
            workspaceId={workspaceId}
            onSubmitted={() => void refresh()}
          />
        ))}
      </div>
      {hub.assignments.length === 0 && (
        <Panel>
          <p className="text-center text-sm text-muted-foreground">No assignments yet.</p>
        </Panel>
      )}
    </div>
  );
}
