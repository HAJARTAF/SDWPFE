import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2 } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { api, ApiClientError, type AdminParentRow, type AdminStudentRow } from "@/lib/api";
import { invalidateEducationHubs } from "@/modules/education/educationSync";

type GroupOption = { id: string; name: string };

function flattenGroups(hierarchy: {
  grades: Array<{ id: string; name: string; groups: GroupOption[] }>;
  unassignedGroups: GroupOption[];
}): GroupOption[] {
  return [...hierarchy.unassignedGroups, ...hierarchy.grades.flatMap((g) => g.groups)];
}

export function AdminParents({ workspaceId }: { workspaceId?: string }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<AdminParentRow[]>([]);
  const [students, setStudents] = useState<AdminStudentRow[]>([]);
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    studentUserId: "",
    groupId: "",
    relationship: "Parent",
    contactPhone: "",
    emergencyContact: "",
    address: "",
  });

  const load = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const [parentsRes, studentsRes, hierarchyRes] = await Promise.all([
        api.adminEducation.parents(workspaceId),
        api.adminEducation.students(workspaceId),
        api.adminEducation.hierarchy(workspaceId),
      ]);
      setRows(parentsRes.parents);
      setStudents(studentsRes.students);
      setGroups(flattenGroups(hierarchyRes.hierarchy));
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = rows.filter((r) => {
    const hay =
      `${r.parentName} ${r.parentEmail} ${r.contactPhone ?? ""} ${r.studentName} ${r.relationship}`.toLowerCase();
    return !q || hay.includes(q.toLowerCase());
  });

  function onStudentPick(studentUserId: string) {
    const student = students.find((s) => String(s.userId) === String(studentUserId));
    setForm((f) => ({
      ...f,
      studentUserId,
      groupId: student?.inClass === true && student.workspaceId ? student.workspaceId : f.groupId,
    }));
  }

  const selectedStudent = students.find((s) => String(s.userId) === String(form.studentUserId));
  const selectedClassName =
    selectedStudent?.groupName ?? groups.find((g) => g.id === form.groupId)?.name;

  async function submitAdd(e?: React.FormEvent) {
    e?.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!workspaceId) {
      setFormError("No workspace selected. Open the dashboard with ?ws= in the URL.");
      return;
    }
    if (!form.studentUserId) {
      setFormError("Select a student.");
      return;
    }
    if (form.studentUserId === form.groupId) {
      setFormError("Invalid student selection. Pick a student from the list, then choose a class.");
      return;
    }
    const resolvedGroupId =
      form.groupId || (selectedStudent?.inClass === true ? selectedStudent.workspaceId : "");
    if (!resolvedGroupId) {
      setFormError(
        "Select a class in the dropdown. If the student is new, pick the class first — they will be enrolled automatically.",
      );
      return;
    }
    if (!form.name.trim() || !form.email.trim()) {
      setFormError("Parent name and email are required.");
      return;
    }
    if (!form.password?.trim()) {
      setFormError("Password is required for the parent login (minimum 8 characters).");
      return;
    }
    if (form.password.length < 8) {
      setFormError("Password must be at least 8 characters.");
      return;
    }

    setSaving(true);
    try {
      const result = await api.adminEducation.createParent(workspaceId, {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password || undefined,
        studentUserId: form.studentUserId,
        groupId: resolvedGroupId,
        relationship: form.relationship.trim() || "Parent",
        contactPhone: form.contactPhone.trim() || undefined,
        emergencyContact: form.emergencyContact.trim() || undefined,
        address: form.address.trim() || undefined,
      });
      setFormSuccess(
        `${result.parent.name} linked to ${result.student.name} in ${result.className}. Parent signs in with ${result.parent.email}.`,
      );
      setForm({
        name: "",
        email: "",
        password: "",
        studentUserId: "",
        groupId: "",
        relationship: "Parent",
        contactPhone: "",
        emergencyContact: "",
        address: "",
      });
      await invalidateEducationHubs(queryClient, workspaceId);
      await load();
      setTimeout(() => {
        setAddOpen(false);
        setFormSuccess(null);
      }, 2000);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not create parent link.";
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function removeLink(relationId: string, label: string) {
    if (!workspaceId) return;
    if (!confirm(`Remove parent link for ${label}?`)) return;
    await api.adminEducation.deleteParentLink(workspaceId, relationId);
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Parents & guardians</h1>
          <p className="text-sm text-muted-foreground">
            Manage parent contacts for your department — email, phone, and student links. Parents
            sign in to their own portal to follow their child&apos;s progress.
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)} disabled={!workspaceId}>
          <Plus className="mr-2 h-4 w-4" />
          Add parent & link student
        </Button>
      </div>

      <Panel
        title="Parent directory"
        subtitle={`${filtered.length} parent link(s) — email & phone`}
      >
        <div className="relative mb-4 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search parent, email, phone, or student…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {loading ? (
          <p className="animate-pulse text-sm text-muted-foreground">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No parents linked yet. Use <strong>Add parent & link student</strong> to create an
            account and connect dashboards.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-4">Parent</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Phone</th>
                  <th className="py-2 pr-4">Student</th>
                  <th className="py-2 pr-4">Relationship</th>
                  <th className="py-2 pr-4">Emergency</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-b border-border/60">
                    <td className="py-2.5 pr-4 font-medium">{r.parentName}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">{r.parentEmail}</td>
                    <td className="py-2.5 pr-4">{r.contactPhone || "—"}</td>
                    <td className="py-2.5 pr-4">
                      <Badge variant="secondary">{r.studentName}</Badge>
                    </td>
                    <td className="py-2.5 pr-4">{r.relationship}</td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {r.emergencyContact || "—"}
                    </td>
                    <td className="py-2.5 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Remove link"
                        onClick={() => void removeLink(r.id, r.parentName)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Sheet open={addOpen} onOpenChange={setAddOpen}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Add parent & link to student</SheetTitle>
            <SheetDescription>
              Creates a parent login (viewer role) in the selected class. The parent uses the email
              below to sign in and sees the linked student on their dashboard.
            </SheetDescription>
          </SheetHeader>
          <form className="mt-6 space-y-4" onSubmit={(e) => void submitAdd(e)}>
            {students.length === 0 ? (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                No students found. Add a student to a class first (Students page), then return here.
              </p>
            ) : null}
            {groups.length === 0 ? (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                No classes found. Create a class under Grades & groups first.
              </p>
            ) : null}
            {formError ? (
              <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </p>
            ) : null}
            {formSuccess ? (
              <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200">
                {formSuccess}
              </p>
            ) : null}
            <div>
              <label className="text-xs text-muted-foreground">Student *</label>
              <select
                className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.studentUserId}
                onChange={(e) => onStudentPick(e.target.value)}
                required
              >
                <option value="">Select student…</option>
                {students.map((s) => (
                  <option key={s.userId} value={String(s.userId)}>
                    {s.name}
                    {s.inClass === false ? " (pick class below)" : ` — ${s.groupName}`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Class / workspace *</label>
              {form.studentUserId && selectedStudent?.inClass === true && selectedClassName ? (
                <Input
                  className="mt-1 bg-muted/50"
                  readOnly
                  value={selectedClassName}
                  title="Class is taken from the selected student"
                />
              ) : (
                <select
                  className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={form.groupId}
                  onChange={(e) => setForm({ ...form, groupId: e.target.value })}
                  required
                >
                  <option value="">Select class…</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              )}
              {form.studentUserId && !selectedStudent?.inClass && groups.length > 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Student will be enrolled in the selected class when you connect the parent.
                </p>
              ) : null}
            </div>
            <Input
              placeholder="Parent full name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            <Input
              type="email"
              placeholder="Parent email (login) *"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
            <Input
              type="password"
              placeholder="Password (required for new parent, min 8)"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              minLength={8}
            />
            <Input
              placeholder="Relationship (e.g. Mother, Father, Guardian)"
              value={form.relationship}
              onChange={(e) => setForm({ ...form, relationship: e.target.value })}
            />
            <Input
              placeholder="Phone number"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
            />
            <Input
              placeholder="Emergency contact"
              value={form.emergencyContact}
              onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
            />
            <Input
              placeholder="Address (optional)"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
            <SheetFooter className="gap-2 sm:flex-col sm:items-stretch">
              <Button type="submit" disabled={saving || !workspaceId || students.length === 0}>
                {saving ? "Saving…" : "Create & connect"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
