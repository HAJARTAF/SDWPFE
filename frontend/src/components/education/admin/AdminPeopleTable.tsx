import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { api, ApiClientError, type AdminTeacherRow, type WorkspaceRole } from "@/lib/api";
import { invalidateEducationHubs } from "@/modules/education/educationSync";
import { cn } from "@/lib/utils";
import { formatErrorMessage, notify } from "@/lib/feedback";

const EMAIL_RE = /^\S+@\S+\.\S+$/;

type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
};

type ManageableRow = {
  userId?: string;
  id?: string;
  workspaceId?: string;
  name?: string;
  parentName?: string;
  email?: string;
};

type GroupOption = { id: string; name: string };

function normalizeIds(ids: Array<string | number | { toString(): string }> | undefined): string[] {
  return [...new Set((ids ?? []).map((id) => String(id)).filter(Boolean))];
}

function isSameId(a: string, b: string) {
  return String(a) === String(b);
}

function filterAssignableGroupIds(ids: string[], options: GroupOption[]) {
  const known = new Set(options.map((g) => String(g.id)));
  return normalizeIds(ids).filter((id) => known.has(id));
}

function selectedGroupNames(ids: string[], options: GroupOption[]) {
  return options.filter((g) => ids.some((id) => isSameId(id, g.id))).map((g) => g.name);
}

function asTeacherRow(row: ManageableRow): AdminTeacherRow {
  return row as unknown as AdminTeacherRow;
}

function flattenGroups(hierarchy: {
  grades: Array<{ id: string; name: string; groups: GroupOption[] }>;
  unassignedGroups: GroupOption[];
}): GroupOption[] {
  return [...hierarchy.unassignedGroups, ...hierarchy.grades.flatMap((g) => g.groups)];
}

export function AdminPeopleTable<T extends ManageableRow>({
  title,
  subtitle,
  loadRows,
  columns,
  searchPlaceholder = "Search…",
  workspaceId,
  manageKind,
  defaultRole = "student",
  addLabel = "Add person",
  canManagePeople = true,
}: {
  title: string;
  subtitle: string;
  loadRows: (q: string) => Promise<T[]>;
  columns: Column<T>[];
  searchPlaceholder?: string;
  workspaceId?: string;
  manageKind?: "member" | "parent";
  defaultRole?: WorkspaceRole;
  addLabel?: string;
  /** Only department heads / admins can create accounts (matches backend). */
  canManagePeople?: boolean;
}) {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [editRow, setEditRow] = useState<T | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [role, setRole] = useState<WorkspaceRole>(defaultRole);
  const [courses, setCourses] = useState("");
  const [editGroupIds, setEditGroupIds] = useState<string[]>([]);
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addForm, setAddForm] = useState({
    name: "",
    email: "",
    password: "",
    groupIds: [] as string[],
    workspaceRole: defaultRole as WorkspaceRole,
    teachingCourses: "",
  });

  const isMultiClassRole = addForm.workspaceRole === "teacher";

  const fetch = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await loadRows(q));
    } finally {
      setLoading(false);
    }
  }, [loadRows, q]);

  useEffect(() => {
    const t = setTimeout(() => void fetch(), 300);
    return () => clearTimeout(t);
  }, [fetch]);

  useEffect(() => {
    if (!workspaceId) return;
    api.adminEducation
      .hierarchy(workspaceId)
      .then((r) => {
        setGroups(flattenGroups(r.hierarchy));
      })
      .catch(() => setGroups([]));
  }, [workspaceId]);

  useEffect(() => {
    if (addOpen) {
      setAddError(null);
      setAddForm((f) => ({
        ...f,
        workspaceRole: defaultRole,
      }));
    }
  }, [addOpen, defaultRole]);

  useEffect(() => {
    if (!editRow || groups.length === 0) return;
    const teacherRow = editRow as unknown as AdminTeacherRow;
    const fromRow = normalizeIds(teacherRow.assignedGroupIds ?? teacherRow.workspaceIds ?? []);
    setEditGroupIds(filterAssignableGroupIds(fromRow, groups));
  }, [editRow, groups]);

  function toggleGroup(groupId: string) {
    setAddForm((f) => {
      if (!isMultiClassRole) {
        return { ...f, groupIds: [groupId] };
      }
      const has = f.groupIds.includes(groupId);
      return {
        ...f,
        groupIds: has ? f.groupIds.filter((id) => id !== groupId) : [...f.groupIds, groupId],
      };
    });
  }

  function toggleEditGroup(groupId: string) {
    const id = String(groupId);
    setEditGroupIds((current) => {
      if (role !== "teacher") return [id];
      return current.some((currentId) => isSameId(currentId, id))
        ? current.filter((currentId) => !isSameId(currentId, id))
        : [...current, id];
    });
  }

  function validateAddForm(): string | null {
    if (!addForm.name.trim()) return "Name is required.";
    const email = addForm.email.trim();
    if (!email) return "Email is required.";
    if (!EMAIL_RE.test(email)) return "Enter a valid email (e.g. name@school.edu).";
    if (isMultiClassRole) {
      if (addForm.groupIds.length === 0) return "Select at least one class or group.";
    } else if (addForm.groupIds.length !== 1) {
      return "Select a class or group.";
    }
    if (addForm.password && addForm.password.length < 8) {
      return "Password must be at least 8 characters.";
    }
    return null;
  }

  async function syncAll() {
    await invalidateEducationHubs(queryClient, workspaceId);
    await fetch();
  }

  async function saveEdit() {
    if (!workspaceId || !editRow?.userId) return;
    const wsIds = editGroupIds.length
      ? normalizeIds(editGroupIds)
      : asTeacherRow(editRow).workspaceIds?.length
        ? normalizeIds(asTeacherRow(editRow).workspaceIds)
        : editRow.workspaceId
          ? normalizeIds([editRow.workspaceId])
          : [];
    if (!wsIds.length) {
      notify.warning("Select at least one class or group for this professor.", {
        id: "member-edit-validation",
      });
      return;
    }
    if (role !== "teacher" && wsIds.length > 1) {
      notify.warning("Only teachers can be assigned to multiple groups.", {
        id: "member-edit-validation",
      });
      return;
    }
    setSaving(true);
    try {
      const courseList = courses
        ? courses
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean)
        : undefined;
      const result = await api.adminEducation.updateMember(workspaceId, {
        userId: editRow.userId,
        workspaceId: wsIds[0],
        workspaceIds: wsIds,
        workspaceRole: role,
        teachingCourses: courseList,
      });
      if (newPassword.length >= 8 && editRow.userId) {
        await api.adminEducation.resetPersonPassword(workspaceId, editRow.userId, newPassword);
      }
      const assignedGroups =
        result.assignedGroups ??
        selectedGroupNames(wsIds, groups) ??
        asTeacherRow(editRow).assignedGroups ??
        [];
      const userId = String(editRow.userId);
      setRows((prev) =>
        prev.map((row) => {
          if (String(row.userId) !== userId) return row;
          return {
            ...row,
            workspaceId: wsIds[0],
            workspaceIds: wsIds,
            assignedGroupIds: wsIds,
            assignedGroups,
            teachingCourses: courseList ?? asTeacherRow(row).teachingCourses,
            workload: wsIds.length,
            workspaceRole: role,
          } as T;
        }),
      );
      setEditRow(null);
      setEditGroupIds([]);
      setNewPassword("");
      notify.success("Professor assignment updated.", { id: "member-edit" });
      await syncAll();
    } catch (err) {
      notify.apiError(err, "Could not update member.", { id: "member-edit-error" });
    } finally {
      setSaving(false);
    }
  }

  async function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId) return;
    const validationError = validateAddForm();
    if (validationError) {
      setAddError(validationError);
      return;
    }
    setSaving(true);
    setAddError(null);
    try {
      const result = await api.adminEducation.createPerson(workspaceId, {
        name: addForm.name.trim(),
        email: addForm.email.trim().toLowerCase(),
        password: addForm.password,
        workspaceRole: addForm.workspaceRole,
        groupIds: addForm.groupIds,
        teachingCourses: addForm.teachingCourses
          ? addForm.teachingCourses
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean)
          : undefined,
      });
      setAddOpen(false);
      setAddForm({
        name: "",
        email: "",
        password: "",
        groupIds: [],
        workspaceRole: defaultRole,
        teachingCourses: "",
      });
      const classLabel = result.assignedGroups?.length
        ? result.assignedGroups.join(", ")
        : "the class";
      notify.success(
        result.created
          ? `${result.user.name} was created and assigned to ${classLabel}.`
          : `${result.user.name} was assigned to ${classLabel}.`,
        { id: "member-add" },
      );
      await syncAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.status === 403
            ? "Only a department head can add people. Sign in as department head."
            : err.message
          : formatErrorMessage(err, "Could not create account. Try again.");
      setAddError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function removeRow(row: T) {
    if (!workspaceId) return;
    const label = row.name ?? row.parentName ?? "this person";
    const wsIdsForConfirm = asTeacherRow(row).workspaceIds?.length
      ? asTeacherRow(row).workspaceIds!
      : row.workspaceId
        ? [row.workspaceId]
        : [];
    const removeMsg =
      wsIdsForConfirm.length > 1
        ? `Remove ${label} from all ${wsIdsForConfirm.length} assigned classes?`
        : `Remove ${label} from this class/workspace?`;
    if (!confirm(removeMsg)) return;
    if (manageKind === "parent" && row.id) {
      await api.adminEducation.deleteParentLink(workspaceId, row.id);
    } else if (row.userId) {
      const wsIds = asTeacherRow(row).workspaceIds?.length
        ? asTeacherRow(row).workspaceIds!
        : row.workspaceId
          ? [row.workspaceId]
          : [];
      for (const wsId of wsIds) {
        await api.adminEducation.removeMember(workspaceId, row.userId, wsId);
      }
    }
    await syncAll();
  }

  const cols =
    workspaceId && manageKind
      ? [
          ...columns,
          {
            key: "actions",
            header: "",
            render: (row: T) => (
              <div className="flex justify-end gap-1">
                {manageKind === "member" && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Edit / reset password"
                    onClick={() => {
                      const teacherRow = row as unknown as AdminTeacherRow;
                      const rowWorkspaceIds = normalizeIds(
                        teacherRow.assignedGroupIds ?? teacherRow.workspaceIds,
                      );
                      const fallbackWorkspaceIds = normalizeIds(
                        row.workspaceId ? [row.workspaceId] : [],
                      );
                      const assignableIds = filterAssignableGroupIds(
                        rowWorkspaceIds.length ? rowWorkspaceIds : fallbackWorkspaceIds,
                        groups,
                      );
                      setEditRow(row);
                      setRole(
                        (row as { workspaceRole?: WorkspaceRole }).workspaceRole ?? defaultRole,
                      );
                      setCourses(teacherRow.teachingCourses?.join(", ") ?? "");
                      setEditGroupIds(assignableIds);
                      setNewPassword("");
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  title="Remove"
                  onClick={() => void removeRow(row)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ),
          },
        ]
      : columns;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {workspaceId && manageKind === "member" && canManagePeople && (
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            {addLabel}
          </Button>
        )}
      </div>

      <Panel title="Directory" subtitle={`${rows.length} records`}>
        <div className="relative mb-4 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder={searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {loading ? (
          <p className="animate-pulse text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  {cols.map((c) => (
                    <th key={c.key} className="py-2 pr-4">
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={String(row.userId ?? row.id)}
                    className="border-b border-border/60 hover:bg-muted/30"
                  >
                    {cols.map((c) => (
                      <td key={c.key} className="py-2.5 pr-4">
                        {c.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Sheet open={addOpen} onOpenChange={setAddOpen}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{addLabel}</SheetTitle>
            <SheetDescription>
              Creates an account or adds an existing email to one or more classes. Teachers can be
              assigned to multiple groups at once.
            </SheetDescription>
          </SheetHeader>
          <form className="mt-6 space-y-4" onSubmit={submitAdd}>
            <Input
              placeholder="Full name"
              value={addForm.name}
              onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
              required
            />
            <Input
              type="email"
              placeholder="Email (e.g. teacher@school.edu)"
              value={addForm.email}
              onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
              required
              autoComplete="off"
            />
            <Input
              type="password"
              placeholder="Password (min 8 characters, required for new accounts)"
              value={addForm.password}
              onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
              minLength={8}
              autoComplete="new-password"
            />
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={addForm.workspaceRole}
              onChange={(e) => {
                const workspaceRole = e.target.value as WorkspaceRole;
                setAddForm((f) => ({
                  ...f,
                  workspaceRole,
                  groupIds: workspaceRole === "teacher" ? f.groupIds : f.groupIds.slice(0, 1),
                }));
              }}
            >
              <option value="student">Student</option>
              <option value="teacher">Teacher</option>
              <option value="manager">Department head</option>
            </select>
            <div className="space-y-2">
              <p className="text-sm font-medium">
                {isMultiClassRole ? "Classes / groups" : "Class / group"}
              </p>
              <p className="text-xs text-muted-foreground">
                {isMultiClassRole
                  ? "Teachers can teach in multiple classes — select all that apply."
                  : "Students and department heads are assigned to one class."}
              </p>
              {isMultiClassRole ? (
                <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-input p-3">
                  {groups.map((g) => (
                    <label key={g.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-input"
                        checked={addForm.groupIds.includes(g.id)}
                        onChange={() => toggleGroup(g.id)}
                      />
                      <span>{g.name}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={addForm.groupIds[0] ?? ""}
                  onChange={(e) =>
                    setAddForm({ ...addForm, groupIds: e.target.value ? [e.target.value] : [] })
                  }
                  required
                >
                  <option value="">Select class / group</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              )}
              {isMultiClassRole && addForm.groupIds.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  {addForm.groupIds.length} class{addForm.groupIds.length === 1 ? "" : "es"}{" "}
                  selected
                </p>
              ) : null}
            </div>
            {addForm.workspaceRole === "teacher" && (
              <Input
                placeholder="Courses (comma-separated)"
                value={addForm.teachingCourses}
                onChange={(e) => setAddForm({ ...addForm, teachingCourses: e.target.value })}
              />
            )}
            {addError ? (
              <p className="text-sm text-destructive" role="alert">
                {addError}
              </p>
            ) : null}
            <SheetFooter>
              <Button type="submit" disabled={saving || groups.length === 0}>
                {saving ? "Saving…" : "Create & assign"}
              </Button>
            </SheetFooter>
            {groups.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Create a grade and class under Grades &amp; groups before adding people.
              </p>
            ) : null}
          </form>
        </SheetContent>
      </Sheet>

      <Sheet open={!!editRow} onOpenChange={(o) => !o && setEditRow(null)}>
        {editRow ? (
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Edit member</SheetTitle>
              <SheetDescription>
                {editRow.name ?? editRow.email} — change assigned groups, role, courses, or set a
                new password if they forgot theirs.
              </SheetDescription>
            </SheetHeader>
            <div className="mt-6 space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  {role === "teacher" ? "Assigned groups" : "Assigned group"}
                </p>
                {role === "teacher" ? (
                  <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-input p-3">
                    {groups.map((g) => (
                      <label key={g.id} className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-input"
                          checked={editGroupIds.some((id) => isSameId(id, g.id))}
                          onChange={() => toggleEditGroup(g.id)}
                        />
                        <span>{g.name}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={editGroupIds[0] ?? ""}
                    onChange={(e) => setEditGroupIds(e.target.value ? [e.target.value] : [])}
                    required
                  >
                    <option value="">Select class / group</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                )}
                <p className="text-xs text-muted-foreground">
                  {editGroupIds.length} class{editGroupIds.length === 1 ? "" : "es"} selected
                </p>
                {editGroupIds.length > 0 ? (
                  <p className="text-xs font-medium text-foreground">
                    {selectedGroupNames(editGroupIds, groups).join(", ")}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Select one or more classes — changes apply when you save.
                  </p>
                )}
              </div>
              <label className="block text-sm">
                Role
                <select
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={role}
                  onChange={(e) => {
                    const nextRole = e.target.value as WorkspaceRole;
                    setRole(nextRole);
                    setEditGroupIds((ids) => (nextRole === "teacher" ? ids : ids.slice(0, 1)));
                  }}
                >
                  <option value="student">Student</option>
                  <option value="teacher">Teacher</option>
                  <option value="manager">Department head</option>
                </select>
              </label>
              <label className="block text-sm">
                Teaching courses (comma-separated)
                <Input
                  className="mt-1"
                  value={courses}
                  onChange={(e) => setCourses(e.target.value)}
                />
              </label>
              <label className="block text-sm">
                New password (optional, min 8 characters)
                <Input
                  className="mt-1"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current"
                />
              </label>
            </div>
            <SheetFooter className="mt-6">
              <Button
                onClick={() => void saveEdit()}
                disabled={saving || editGroupIds.length === 0}
              >
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </SheetFooter>
          </SheetContent>
        ) : null}
      </Sheet>
    </div>
  );
}

export function StatusDot({ status }: { status: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          status === "online"
            ? "bg-emerald-500"
            : status === "away"
              ? "bg-amber-500"
              : "bg-muted-foreground",
        )}
      />
      <span className="capitalize text-xs">{status}</span>
    </span>
  );
}

export function AdminStudents({
  workspaceId,
  canManagePeople = true,
}: {
  workspaceId?: string;
  canManagePeople?: boolean;
}) {
  const load = useCallback(
    async (q: string) => {
      if (!workspaceId) return [];
      const res = await api.adminEducation.students(workspaceId, q || undefined);
      return res.students;
    },
    [workspaceId],
  );
  return (
    <AdminPeopleTable
      title="Students"
      subtitle="Add students and teachers to classes; department heads manage the school structure"
      loadRows={load}
      workspaceId={workspaceId}
      manageKind="member"
      canManagePeople={canManagePeople}
      defaultRole="student"
      addLabel="Add student"
      searchPlaceholder="Search by name or email"
      columns={[
        {
          key: "name",
          header: "Name",
          render: (r) => <span className="font-medium">{r.name}</span>,
        },
        {
          key: "email",
          header: "Email",
          render: (r) => <span className="text-muted-foreground">{r.email}</span>,
        },
        { key: "group", header: "Group", render: (r) => r.groupName },
        {
          key: "active",
          header: "Status",
          render: (r) => (
            <Badge variant={r.active ? "default" : "secondary"}>
              {r.active ? "Active" : "Inactive"}
            </Badge>
          ),
        },
      ]}
    />
  );
}

export function AdminProfessors({
  workspaceId,
  canManagePeople = true,
}: {
  workspaceId?: string;
  canManagePeople?: boolean;
}) {
  const load = useCallback(
    async (q: string) => {
      if (!workspaceId) return [];
      const res = await api.adminEducation.teachers(workspaceId, q || undefined);
      return res.teachers;
    },
    [workspaceId],
  );
  return (
    <AdminPeopleTable<AdminTeacherRow>
      title="Professors & staff"
      subtitle="Add faculty or workers, assign courses, reset passwords"
      loadRows={load}
      workspaceId={workspaceId}
      manageKind="member"
      canManagePeople={canManagePeople}
      defaultRole="teacher"
      addLabel="Add professor / staff"
      columns={[
        {
          key: "name",
          header: "Name",
          render: (r) => <span className="font-medium">{r.name}</span>,
        },
        {
          key: "email",
          header: "Email",
          render: (r) => <span className="text-muted-foreground">{r.email}</span>,
        },
        { key: "groups", header: "Groups", render: (r) => r.assignedGroups?.join(", ") ?? "—" },
        {
          key: "courses",
          header: "Courses",
          render: (r) => (r.teachingCourses?.length ? r.teachingCourses.join(", ") : "—"),
        },
        { key: "status", header: "Status", render: (r) => <StatusDot status={r.status} /> },
        {
          key: "load",
          header: "Classes",
          render: (r) => `${r.workload} class${r.workload === 1 ? "" : "es"}`,
        },
      ]}
    />
  );
}
