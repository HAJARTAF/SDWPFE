import { useCallback, useEffect, useState } from "react";
import {
  api,
  ApiClientError,
  type HrDepartment,
  type HrDocument,
  type HrEmployee,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import { HR_DOC_TYPES } from "@/modules/hr/documentLabels";
import { notify } from "@/lib/feedback";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

type DestinationType = "employee" | "employees" | "department" | "company";

export function HrDocuments({ workspaceId }: { workspaceId: string }) {
  const [docs, setDocs] = useState<HrDocument[]>([]);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [departments, setDepartments] = useState<HrDepartment[]>([]);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState<string>("contract");
  const [destinationType, setDestinationType] = useState<DestinationType>("company");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [departmentId, setDepartmentId] = useState("");
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ documents }, { employees: em }, { departments: depts }] = await Promise.all([
        api.hr.listDocuments(workspaceId),
        api.hr.listEmployees(workspaceId),
        api.hr.listDepartments(workspaceId),
      ]);
      setDocs(documents);
      setEmployees(em);
      setDepartments(depts);
    } catch (e) {
      notify.error(e instanceof ApiClientError ? e.message : "Could not load documents");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  function toggleUser(userId: string) {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      notify.warning("Select a file to upload");
      return;
    }
    if (destinationType === "employees" && selectedUserIds.length === 0) {
      notify.warning("Select at least one employee");
      return;
    }
    if (destinationType === "department" && !departmentId) {
      notify.warning("Select a department");
      return;
    }

    setUploading(true);
    try {
      await api.hr.uploadDocument(workspaceId, file, {
        title: title || file.name,
        docType,
        destinationType,
        userId: destinationType === "employee" ? selectedUserIds[0] : undefined,
        userIds: destinationType === "employees" ? selectedUserIds : undefined,
        departmentId: destinationType === "department" ? departmentId : undefined,
      });
      notify.success("Document sent");
      setFile(null);
      setTitle("");
      setSelectedUserIds([]);
      await load();
    } catch (err) {
      notify.error(err instanceof ApiClientError ? err.message : "Could not send document");
    } finally {
      setUploading(false);
    }
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="Documents"
        description="Send HR documents to employees, departments, or company-wide."
      />

      <Panel title="Send document">
        <form onSubmit={upload} className="space-y-4 max-w-xl">
          <div className="space-y-1">
            <Label>Destination</Label>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={destinationType}
              onChange={(e) => setDestinationType(e.target.value as DestinationType)}
            >
              <option value="company">Company-wide</option>
              <option value="department">Department</option>
              <option value="employees">Multiple employees</option>
              <option value="employee">Single employee (first selected)</option>
            </select>
          </div>

          {destinationType === "department" ? (
            <div className="space-y-1">
              <Label>Department</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {destinationType === "employees" || destinationType === "employee" ? (
            <div className="space-y-1">
              <Label>Employees</Label>
              <ul className="max-h-40 overflow-y-auto rounded border p-2 space-y-1 text-sm">
                {employees.map((emp) => (
                  <li key={emp.id}>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedUserIds.includes(emp.userId)}
                        onChange={() => toggleUser(emp.userId)}
                      />
                      {emp.fullName}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="space-y-1">
            <Label>Document type</Label>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
            >
              {HR_DOC_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit" disabled={!file || uploading}>
            {uploading ? "Sending…" : "Send document"}
          </Button>
        </form>
      </Panel>

      <Panel title="Document history">
        {docs.length === 0 ? (
          <HrEmpty message="No documents yet." />
        ) : (
          <ul className="space-y-2 text-sm">
            {docs.map((d) => (
              <li key={d.id} className="flex justify-between gap-2">
                <span>
                  {d.title} <span className="text-muted-foreground">({d.docType})</span>
                </span>
                {d.fileUrl ? (
                  <a
                    className="text-primary underline"
                    href={`${API_URL}${d.fileUrl}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Download
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
