import { useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Download,
  Eye,
  FileArchive,
  FileImage,
  FileText,
  FileType,
  Search,
  SortAsc,
  SortDesc,
} from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
import type { StudentEducationDocument } from "@/lib/api";
import { StudentEducationBanner } from "./StudentEducationBanner";
import { cn } from "@/lib/utils";

const CATEGORY_OPTIONS = [
  { value: "", label: "All categories" },
  { value: "course_materials", label: "Course Materials" },
  { value: "td_exercises", label: "TD Exercises" },
  { value: "tp_resources", label: "TP Resources" },
  { value: "assignments", label: "Assignments" },
  { value: "exam_resources", label: "Exam Resources" },
  { value: "administrative", label: "Administrative" },
];

function formatBytes(n?: number) {
  if (n == null || n <= 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function FileIcon({ fileType }: { fileType?: string }) {
  if (fileType === "image") return <FileImage className="h-5 w-5" />;
  if (fileType === "zip") return <FileArchive className="h-5 w-5" />;
  return <FileText className="h-5 w-5" />;
}

export function StudentDocuments({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, isOffline, isEmpty } = useStudentEducation(workspaceId);
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sort, setSort] = useState<"date_desc" | "date_asc" | "title" | "subject">("date_desc");
  const [preview, setPreview] = useState<StudentEducationDocument | null>(null);

  const center = hub.documentCenter;
  const documents = center?.documents ?? hub.documents;
  const recent = center?.recent ?? documents.slice(0, 6);
  const subjects = center?.subjects ?? [...new Set(documents.map((d) => d.course))].sort();

  const filtered = useMemo(() => {
    let list = [...documents];
    const q = search.trim().toLowerCase();
    if (courseFilter) list = list.filter((d) => d.course === courseFilter);
    if (categoryFilter) list = list.filter((d) => (d.category ?? "") === categoryFilter);
    if (q) {
      list = list.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          (d.course || "").toLowerCase().includes(q) ||
          (d.fileName || "").toLowerCase().includes(q) ||
          (d.uploadedBy || "").toLowerCase().includes(q),
      );
    }
    const sorters = {
      date_desc: (a: StudentEducationDocument, b: StudentEducationDocument) =>
        new Date(b.uploadedAt || b.createdAt || 0).getTime() -
        new Date(a.uploadedAt || a.createdAt || 0).getTime(),
      date_asc: (a: StudentEducationDocument, b: StudentEducationDocument) =>
        new Date(a.uploadedAt || a.createdAt || 0).getTime() -
        new Date(b.uploadedAt || b.createdAt || 0).getTime(),
      title: (a: StudentEducationDocument, b: StudentEducationDocument) =>
        a.title.localeCompare(b.title),
      subject: (a: StudentEducationDocument, b: StudentEducationDocument) =>
        (a.course || "").localeCompare(b.course || ""),
    };
    list.sort(sorters[sort]);
    return list;
  }, [documents, search, courseFilter, categoryFilter, sort]);

  const downloadUrl = (doc: StudentEducationDocument) =>
    doc.downloadUrl || doc.url || doc.dataUrl || null;

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading document center…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Document center</h1>
        <p className="text-sm text-muted-foreground">
          Course materials, TD/TP resources, assignments, and official files from professors and
          administration
        </p>
      </div>

      {isOffline && <StudentEducationBanner variant="offline" />}
      {isEmpty && documents.length === 0 && !isOffline && (
        <StudentEducationBanner variant="empty" />
      )}

      {recent.length > 0 && (
        <Panel title="Recently uploaded" subtitle="Latest files in your workspace">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} onPreview={() => setPreview(doc)} compact />
            ))}
          </div>
        </Panel>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by title, subject, professor…"
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          {CATEGORY_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSort(sort === "date_desc" ? "date_asc" : "date_desc")}
        >
          {sort === "date_desc" ? (
            <SortDesc className="mr-1 h-4 w-4" />
          ) : (
            <SortAsc className="mr-1 h-4 w-4" />
          )}
          Date
        </Button>
        <span className="text-xs text-muted-foreground">{filtered.length} file(s)</span>
      </div>

      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant={courseFilter === null ? "default" : "outline"}
          onClick={() => setCourseFilter(null)}
        >
          All subjects
        </Button>
        {subjects.map((c) => (
          <Button
            key={c}
            size="sm"
            variant={courseFilter === c ? "default" : "outline"}
            onClick={() => setCourseFilter(c)}
          >
            {c}
          </Button>
        ))}
      </div>

      <div className="space-y-2">
        {filtered.map((doc) => (
          <DocumentRow key={doc.id} doc={doc} onPreview={() => setPreview(doc)} />
        ))}
      </div>

      {filtered.length === 0 && (
        <Panel>
          <p className="text-center text-sm text-muted-foreground">
            No documents match your filters.
          </p>
        </Panel>
      )}

      <Sheet open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <SheetContent className="w-full sm:max-w-lg">
          {preview && (
            <>
              <SheetHeader>
                <SheetTitle>{preview.title}</SheetTitle>
                <SheetDescription>
                  {preview.categoryLabel ?? preview.category} · {preview.course}
                </SheetDescription>
              </SheetHeader>
              <div className="mt-4 space-y-3 text-sm">
                <MetaRow label="Uploaded by" value={preview.uploadedBy} />
                <MetaRow
                  label="Upload date"
                  value={
                    preview.uploadedAt || preview.createdAt
                      ? format(new Date(preview.uploadedAt || preview.createdAt!), "PPP")
                      : "—"
                  }
                />
                <MetaRow
                  label="File type"
                  value={(preview.fileType || preview.kind || "file").toUpperCase()}
                />
                <MetaRow label="Size" value={formatBytes(preview.size)} />
                {preview.description && (
                  <p className="rounded-lg bg-muted/50 p-3 text-muted-foreground">
                    {preview.description}
                  </p>
                )}
                {preview.previewable && downloadUrl(preview) && (
                  <div className="mt-4 max-h-[50vh] overflow-auto rounded-lg border border-border">
                    {(preview.fileType === "image" || preview.mimeType?.startsWith("image/")) && (
                      <img src={downloadUrl(preview)!} alt={preview.title} className="max-w-full" />
                    )}
                    {(preview.fileType === "pdf" || preview.mimeType === "application/pdf") && (
                      <iframe
                        title={preview.title}
                        src={downloadUrl(preview)!}
                        className="h-[min(50vh,480px)] w-full"
                      />
                    )}
                  </div>
                )}
                <div className="flex gap-2 pt-2">
                  {downloadUrl(preview) && (
                    <Button size="sm" asChild>
                      <a href={downloadUrl(preview)!} download={preview.fileName || preview.title}>
                        <Download className="mr-1.5 h-4 w-4" />
                        Download
                      </a>
                    </Button>
                  )}
                  {preview.previewable && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={downloadUrl(preview)!} target="_blank" rel="noopener noreferrer">
                        <Eye className="mr-1.5 h-4 w-4" />
                        Open
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <p>
      <span className="text-muted-foreground">{label}: </span>
      <span className="font-medium">{value}</span>
    </p>
  );
}

function DocumentRow({
  doc,
  onPreview,
  compact,
}: {
  doc: StudentEducationDocument;
  onPreview: () => void;
  compact?: boolean;
}) {
  const href = doc.downloadUrl || doc.url || doc.dataUrl;
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border border-border bg-card transition-all hover:shadow-md",
        compact ? "p-3" : "p-4",
      )}
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
        style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
      >
        <FileIcon fileType={doc.fileType} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{doc.title}</p>
        <p className="text-xs text-muted-foreground">
          {doc.uploadedBy}
          {(doc.uploadedAt || doc.createdAt) &&
            ` · ${format(new Date(doc.uploadedAt || doc.createdAt!), "MMM d, yyyy")}`}
        </p>
        <div className="mt-2 flex flex-wrap gap-1">
          <Badge variant="secondary" className="text-[10px]">
            {doc.course}
          </Badge>
          <Badge variant="outline" className="text-[10px]">
            {doc.categoryLabel ?? doc.category ?? doc.kind}
          </Badge>
          <Badge variant="outline" className="text-[10px] uppercase">
            <FileType className="mr-0.5 inline h-3 w-3" />
            {doc.fileType || "file"}
          </Badge>
          {doc.size != null && (
            <Badge variant="outline" className="text-[10px]">
              {formatBytes(doc.size)}
            </Badge>
          )}
        </div>
        <div className="mt-2 flex gap-2">
          {href && (
            <Button variant="outline" size="sm" asChild>
              <a href={href} download={doc.fileName || doc.title}>
                <Download className="mr-1 h-3.5 w-3.5" />
                Download
              </a>
            </Button>
          )}
          {(doc.previewable || href) && (
            <Button variant="ghost" size="sm" onClick={onPreview}>
              <Eye className="mr-1 h-3.5 w-3.5" />
              Preview
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
