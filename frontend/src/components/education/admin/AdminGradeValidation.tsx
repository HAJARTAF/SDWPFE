import { useCallback, useEffect, useRef, useState } from "react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api, type ImportedGradePreviewRow, type PendingGradeRow } from "@/lib/api";
import { useAdminEducation } from "@/modules/education/admin/useAdminEducation";
import { format } from "date-fns";
import { Download, Upload } from "lucide-react";
import { notify } from "@/lib/feedback";

export function AdminGradeValidation({ workspaceId }: { workspaceId?: string }) {
  const { isOffline, refresh } = useAdminEducation(workspaceId);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [grades, setGrades] = useState<PendingGradeRow[]>([]);
  const [importPreview, setImportPreview] = useState<ImportedGradePreviewRow[] | null>(null);
  const [importSummary, setImportSummary] = useState<{
    total: number;
    valid: number;
    invalid: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);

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
      notify.success(action === "approve" ? "Grade approved." : "Grade rejected.", {
        id: "grade-validate",
      });
    } catch (err) {
      notify.apiError(err, "Could not update grade.", { id: "grade-validate-error" });
    } finally {
      setBusy(false);
    }
  }

  async function exportExcel() {
    if (!workspaceId) return;
    setImportBusy(true);
    try {
      await api.adminEducation.exportGradesExcel(workspaceId);
      notify.success("Excel file downloaded.", { id: "grades-export" });
    } catch (err) {
      notify.apiError(err, "Export failed.", { id: "grades-export-error" });
    } finally {
      setImportBusy(false);
    }
  }

  async function onImportFile(file: File) {
    if (!workspaceId) return;
    setImportBusy(true);
    try {
      const res = await api.adminEducation.previewGradesImport(workspaceId, file);
      setImportPreview(res.rows);
      setImportSummary(res.summary);
      notify.success(`${res.summary.total} row(s) loaded from Excel.`, {
        id: "grades-import-preview",
      });
    } catch (err) {
      notify.apiError(err, "Import failed.", { id: "grades-import-preview-error" });
      setImportPreview(null);
      setImportSummary(null);
    } finally {
      setImportBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function applyImport() {
    if (!workspaceId || !importPreview?.length) return;
    const validRows = importPreview.filter((r) => r.valid);
    if (!validRows.length) {
      notify.warning("No valid rows to save.", { id: "grades-import-apply" });
      return;
    }
    setImportBusy(true);
    try {
      const res = await api.adminEducation.applyGradesImport(workspaceId, validRows);
      notify.success(`${res.saved} grade(s) submitted for validation.`, {
        id: "grades-import-apply",
      });
      if (res.skipped.length) {
        notify.info(`${res.skipped.length} row(s) skipped.`, { id: "grades-import-skipped" });
      }
      setImportPreview(null);
      setImportSummary(null);
      await load();
      await refresh();
    } catch (err) {
      notify.apiError(err, "Could not save imported grades.", { id: "grades-import-apply-error" });
    } finally {
      setImportBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Grade validation</h1>
          <p className="text-sm text-muted-foreground">
            Review teacher submissions — approved grades become visible to students. Import or
            export Excel files for bulk updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImportFile(file);
            }}
          />
          <Button
            variant="outline"
            disabled={!workspaceId || importBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="mr-2 h-4 w-4" />
            Import Excel
          </Button>
          <Button
            variant="outline"
            disabled={!workspaceId || importBusy}
            onClick={() => void exportExcel()}
          >
            <Download className="mr-2 h-4 w-4" />
            Export Excel
          </Button>
        </div>
      </div>

      {importPreview && importSummary ? (
        <Panel
          title="Imported preview"
          subtitle={`${importSummary.valid} valid · ${importSummary.invalid} with errors · ${importSummary.total} total`}
        >
          <div className="mb-4 flex flex-wrap gap-2">
            <Button
              disabled={importBusy || importSummary.valid === 0}
              onClick={() => void applyImport()}
            >
              Save valid rows for validation
            </Button>
            <Button
              variant="ghost"
              disabled={importBusy}
              onClick={() => {
                setImportPreview(null);
                setImportSummary(null);
              }}
            >
              Clear preview
            </Button>
          </div>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Class</th>
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2">Exam</th>
                  <th className="px-3 py-2">Grade</th>
                  <th className="px-3 py-2">Coef.</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {importPreview.map((row) => (
                  <tr key={row.rowNumber} className="border-b border-border last:border-0">
                    <td className="px-3 py-2 text-muted-foreground">{row.rowNumber}</td>
                    <td className="px-3 py-2">
                      <p className="font-medium">{row.studentName || "—"}</p>
                      {row.studentEmail ? (
                        <p className="text-xs text-muted-foreground">{row.studentEmail}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">{row.className || "—"}</td>
                    <td className="px-3 py-2">{row.subject || "—"}</td>
                    <td className="px-3 py-2">{row.title || "—"}</td>
                    <td className="px-3 py-2">
                      {row.grade} / {row.maxGrade}
                    </td>
                    <td className="px-3 py-2">{row.coefficient}</td>
                    <td className="px-3 py-2">
                      {row.valid ? (
                        <Badge variant="outline">Valid</Badge>
                      ) : (
                        <div className="space-y-1">
                          <Badge variant="destructive">Error</Badge>
                          <p className="text-xs text-destructive">{row.errors.join(" · ")}</p>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      <Panel title="Pending validation" subtitle={`${grades.length} awaiting review`}>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : grades.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No grades pending validation. Export an Excel template or import a file to add grades in
            bulk.
          </p>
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
                      <span className="ml-2 text-sm font-normal text-muted-foreground">
                        · coefficient {g.coefficient ?? 1}
                      </span>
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
