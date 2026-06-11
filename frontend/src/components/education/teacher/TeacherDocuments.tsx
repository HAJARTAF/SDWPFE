import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { FileText, Upload } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { api } from "@/lib/api";
import { notify, scrollToRef } from "@/lib/feedback";
import { CourseSelect } from "./CourseSelect";
import {
  flattenClassOptions,
  type ClassOption,
} from "@/components/education/admin/AdminWorkspaceSelector";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

const selectClass =
  "mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50";

type Props = {
  workspaceId?: string;
  /** Education admins (dept head, owner, admin) can target any class/grade. */
  isAdminEducation?: boolean;
};

export function TeacherDocuments({ workspaceId, isAdminEducation = false }: Props) {
  const { hub, teachingCourses, canManageAllCourses, isLoading, isOffline, refresh } =
    useTeacherEducation(workspaceId);
  const libraryRef = useRef<HTMLDivElement>(null);
  const destinations = hub.documentDestinations;
  const canPickDestinations =
    destinations?.canPickDestinations ?? (canManageAllCourses || isAdminEducation);
  const canEditCourse = canManageAllCourses || isAdminEducation || canPickDestinations;
  const defaultCourse = teachingCourses[0] ?? "General";
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [course, setCourse] = useState(defaultCourse);
  const [file, setFile] = useState<File | null>(null);
  const [destinationType, setDestinationType] = useState(canPickDestinations ? "group" : "class");
  const [destinationIds, setDestinationIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const hierarchyQuery = useQuery({
    queryKey: ["education-hierarchy", workspaceId],
    queryFn: () => api.adminEducation.hierarchy(workspaceId!),
    enabled: Boolean(
      workspaceId &&
      canPickDestinations &&
      !destinations?.groups?.length &&
      !destinations?.grades?.length,
    ),
    staleTime: 60_000,
  });

  const classOptions: ClassOption[] = useMemo(() => {
    const fromHub = (destinations?.groups ?? []).map((g) => ({
      id: g.id,
      name: g.name,
      gradeName: g.gradeName ?? undefined,
    }));
    if (fromHub.length) return fromHub;

    if (hierarchyQuery.data?.hierarchy) {
      const flat = flattenClassOptions(hierarchyQuery.data.hierarchy);
      if (flat.length) return flat;
    }

    const label = hub.meta?.className ?? hub.timetable?.className ?? "Current class / group";
    if (workspaceId) return [{ id: workspaceId, name: label }];
    return [];
  }, [
    destinations?.groups,
    hierarchyQuery.data?.hierarchy,
    hub.meta?.className,
    hub.timetable?.className,
    workspaceId,
  ]);

  const gradeOptions = useMemo(() => {
    if (destinations?.grades?.length) return destinations.grades;
    const grades = hierarchyQuery.data?.hierarchy?.grades ?? [];
    return grades.map((g) => ({ id: g.id, name: g.name }));
  }, [destinations?.grades, hierarchyQuery.data?.hierarchy?.grades]);

  const parents = (hub.parentLinks ?? []) as Array<{
    parentUserId?: string;
    parentName?: string;
    parentEmail?: string;
  }>;

  useEffect(() => {
    setCourse((prev) => (prev && prev !== "General" ? prev : defaultCourse));
  }, [defaultCourse]);

  useEffect(() => {
    if (canPickDestinations || !workspaceId) return;
    if (
      (destinationType === "class" || destinationType === "group") &&
      destinationIds.length === 0
    ) {
      setDestinationIds([workspaceId]);
    }
  }, [canPickDestinations, workspaceId, destinationType, destinationIds.length]);

  function setDestination(type: string) {
    setDestinationType(type);
    setFormError(null);
    if (type === "entire_department") {
      setDestinationIds([]);
      return;
    }
    if (!canPickDestinations && workspaceId && (type === "class" || type === "group")) {
      setDestinationIds([workspaceId]);
      return;
    }
    setDestinationIds([]);
  }

  function toggleMultiDestination(id: string) {
    setDestinationIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setFormError(null);
  }

  const destinationReady =
    destinationType === "entire_department" ||
    (destinationType === "student" && destinationIds.length > 0) ||
    (destinationType === "parent" && (destinationIds.length > 0 || parents.length > 0)) ||
    (destinationType !== "student" &&
      destinationType !== "parent" &&
      destinationType !== "entire_department" &&
      destinationIds.length > 0);

  function validateForm(): string | null {
    if (!workspaceId) return "Missing workspace. Refresh the page and try again.";
    if (isOffline) return "You appear to be offline. Reconnect and try again.";
    if (!title.trim()) return "Add a title before publishing.";
    if (!destinationReady) return "Choose who should receive this resource.";
    return null;
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const validationMsg = validateForm();
    if (validationMsg) {
      setFormError(validationMsg);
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
      const result = await api.teacherEducation.uploadDocument(workspaceId!, {
        title: title.trim(),
        description: description.trim(),
        course,
        mimeType,
        fileName: file?.name,
        size: file?.size,
        dataUrl,
        destinationType,
        destinationIds,
      });
      setTitle("");
      setDescription("");
      setFile(null);
      if (canPickDestinations) setDestinationIds([]);
      notify.success(`Published to ${result.count} recipient${result.count === 1 ? "" : "s"}.`, {
        id: "document-upload-success",
      });
      await refresh();
      scrollToRef(libraryRef);
    } catch (err) {
      notify.apiError(err, "Could not publish document.", { id: "document-upload-error" });
    } finally {
      setUploading(false);
    }
  }

  function renderDestinationPicker() {
    if (destinationType === "entire_department") {
      return (
        <p className="mt-1 text-sm text-muted-foreground">
          All students enrolled in this department will receive the resource.
        </p>
      );
    }

    if (destinationType === "student") {
      return (
        <div>
          <label className="text-xs text-muted-foreground">Student</label>
          <select
            className={selectClass}
            value={destinationIds[0] ?? ""}
            onChange={(e) => {
              setDestinationIds(e.target.value ? [e.target.value] : []);
              setFormError(null);
            }}
          >
            <option value="">Select student</option>
            {hub.students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.name}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (destinationType === "parent") {
      return (
        <div>
          <label className="text-xs text-muted-foreground">Parent</label>
          <select
            className={selectClass}
            value={destinationIds[0] ?? ""}
            onChange={(e) => {
              setDestinationIds(e.target.value ? [e.target.value] : []);
              setFormError(null);
            }}
          >
            <option value="">All linked parents in department</option>
            {parents.map((parent) => (
              <option key={parent.parentUserId} value={parent.parentUserId}>
                {parent.parentName ?? parent.parentEmail ?? "Parent"}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (destinationType === "grade") {
      return (
        <div>
          <label className="text-xs text-muted-foreground">Grade level</label>
          <select
            className={selectClass}
            value={destinationIds[0] ?? ""}
            onChange={(e) => {
              setDestinationIds(e.target.value ? [e.target.value] : []);
              setFormError(null);
            }}
          >
            <option value="">Select grade</option>
            {gradeOptions.map((grade) => (
              <option key={grade.id} value={grade.id}>
                {grade.name}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (destinationType === "multiple_classes" || destinationType === "multiple_groups") {
      return (
        <div>
          <label className="text-xs text-muted-foreground">Classes / groups</label>
          <div className="mt-1 max-h-40 space-y-1 overflow-y-auto rounded-md border border-input p-2">
            {classOptions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No classes available.</p>
            ) : (
              classOptions.map((opt) => (
                <label key={opt.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={destinationIds.includes(opt.id)}
                    onChange={() => toggleMultiDestination(opt.id)}
                  />
                  <span>
                    {opt.gradeName ? `${opt.gradeName} · ` : ""}
                    {opt.name}
                  </span>
                </label>
              ))
            )}
          </div>
        </div>
      );
    }

    if (canPickDestinations) {
      return (
        <div>
          <label className="text-xs text-muted-foreground">Class / group</label>
          {classOptions.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">
              No classes found. Choose &quot;Entire department&quot; or add groups under Grades &
              groups.
            </p>
          ) : (
            <select
              className={selectClass}
              value={destinationIds[0] ?? ""}
              onChange={(e) => {
                setDestinationIds(e.target.value ? [e.target.value] : []);
                setFormError(null);
              }}
            >
              <option value="">Select class or group</option>
              {classOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.gradeName ? `${opt.gradeName} · ` : ""}
                  {opt.name}
                </option>
              ))}
            </select>
          )}
        </div>
      );
    }

    const current = classOptions[0];
    return (
      <div>
        <label className="text-xs text-muted-foreground">Class / group</label>
        <Input className="mt-1" value={current?.name ?? "Current class"} readOnly />
      </div>
    );
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading resources...</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Resources & documents</h1>
        <p className="text-sm text-muted-foreground">
          Upload class materials to selected students, parents, groups, classes, or the department.
        </p>
      </div>

      <Panel title="Upload" subtitle="Choose a destination before publishing">
        <form className="max-w-2xl space-y-3" onSubmit={handleUpload}>
          <Input
            placeholder="Title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setFormError(null);
            }}
            required
            disabled={isOffline}
            aria-invalid={Boolean(formError && !title.trim())}
          />
          <CourseSelect
            courses={teachingCourses}
            value={course}
            onChange={setCourse}
            allowFreeText={canEditCourse}
          />

          <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
            <div>
              <label className="text-xs text-muted-foreground">Destination</label>
              <select
                className={selectClass}
                value={destinationType}
                onChange={(e) => setDestination(e.target.value)}
                disabled={isOffline}
              >
                <option value="group">Class / group</option>
                <option value="entire_department">Entire department</option>
                <option value="student">Specific student</option>
                <option value="parent">Parent(s)</option>
                {canPickDestinations ? (
                  <>
                    <option value="grade">Grade level</option>
                    <option value="multiple_groups">Multiple classes / groups</option>
                  </>
                ) : null}
              </select>
            </div>
            {renderDestinationPicker()}
          </div>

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
            <Button
              type="submit"
              disabled={isOffline || uploading || !title.trim() || !destinationReady}
            >
              <Upload className="mr-2 h-4 w-4" />
              {uploading ? "Uploading..." : "Publish resource"}
            </Button>
          </div>
          {formError ? (
            <p className="text-sm text-destructive" role="alert">
              {formError}
            </p>
          ) : null}
        </form>
      </Panel>

      <div ref={libraryRef}>
        <Panel title="Resource library" subtitle={`${hub.documents.length} files`}>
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
                        {doc.description}
                        {doc.description ? " - " : ""}
                        {doc.category ?? doc.kind ?? "Resource"}
                        {doc.destinationType ? ` - ${doc.destinationType}` : ""}
                        {doc.uploadedBy ? ` - ${doc.uploadedBy}` : ""}
                        {doc.createdAt ? ` - ${format(new Date(doc.createdAt), "MMM d")}` : ""}
                      </p>
                    </div>
                  </div>
                  {doc.mimeType?.includes("pdf") || doc.url || doc.downloadUrl ? (
                    <Button variant="ghost" size="sm" asChild>
                      <a
                        href={doc.downloadUrl ?? doc.url ?? "#"}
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
    </div>
  );
}
