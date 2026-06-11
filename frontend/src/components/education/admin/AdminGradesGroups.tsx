import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, School, Trash2, Users } from "lucide-react";
import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAdminEducation } from "@/modules/education/admin/useAdminEducation";
import { notify } from "@/lib/feedback";

type GroupCardData = {
  id: string;
  name: string;
  studentCount: number;
  teacherCount: number;
  attendanceRate?: number | null;
  nextClass?: { title: string; startAt?: string } | null;
};

function GroupCard({
  group,
  sector,
  workspaceId,
  isOffline,
  onDelete,
  compact,
}: {
  group: GroupCardData;
  sector: string;
  workspaceId?: string;
  isOffline: boolean;
  onDelete: (group: GroupCardData) => void;
  compact?: boolean;
}) {
  return (
    <div className="relative rounded-xl border border-border bg-card transition-shadow hover:shadow-md">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute right-2 top-2 z-10 h-8 w-8 text-muted-foreground hover:text-destructive"
        title="Delete group"
        disabled={isOffline}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDelete(group);
        }}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
      <Link
        to="/dashboard/$sector"
        params={{ sector }}
        search={{ view: "group-dashboard", ws: workspaceId, groupId: group.id }}
        className={compact ? "block p-4 pr-12 hover:bg-accent/50" : "block p-4 pr-12"}
      >
        {!compact ? (
          <>
            <div className="flex items-start justify-between">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-lg"
                style={{ background: "var(--sector-glow)" }}
              >
                <School className="h-5 w-5" style={{ color: "var(--sector-primary)" }} />
              </div>
              <Badge variant="secondary">
                {group.attendanceRate != null ? `${group.attendanceRate}%` : "—"} att.
              </Badge>
            </div>
            <h3 className="mt-3 font-semibold">{group.name}</h3>
            <div className="mt-2 flex gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Users className="h-3 w-3" />
                {group.studentCount} students
              </span>
              <span>{group.teacherCount} teachers</span>
            </div>
            {group.nextClass ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Next: {group.nextClass.title}
                {group.nextClass.startAt
                  ? ` · ${format(new Date(group.nextClass.startAt), "MMM d")}`
                  : ""}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <p className="font-medium">{group.name}</p>
            <p className="text-xs text-muted-foreground">{group.studentCount} students</p>
          </>
        )}
      </Link>
    </div>
  );
}

export function AdminGradesGroups({
  workspaceId,
  sector,
}: {
  workspaceId?: string;
  sector: string;
}) {
  const { hub, isOffline, isLoading, createGrade, createGroup, deleteGroup } =
    useAdminEducation(workspaceId);
  const [gradeName, setGradeName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [selectedGradeId, setSelectedGradeId] = useState("");
  const [busy, setBusy] = useState(false);

  async function onCreateGrade(e: React.FormEvent) {
    e.preventDefault();
    if (!gradeName.trim()) return;
    setBusy(true);
    try {
      await createGrade({ name: gradeName.trim() });
      setGradeName("");
    } finally {
      setBusy(false);
    }
  }

  async function onCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) return;
    setBusy(true);
    try {
      await createGroup({ name: groupName.trim(), gradeId: selectedGradeId || undefined });
      setGroupName("");
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteGroup(group: GroupCardData) {
    const memberCount = group.studentCount + group.teacherCount;
    const message =
      memberCount > 0
        ? `Delete "${group.name}"? It has ${group.studentCount} student(s) and ${group.teacherCount} teacher(s). The group will be removed from the list.`
        : `Delete "${group.name}"? This cannot be undone from the UI.`;
    if (!confirm(message)) return;
    setBusy(true);
    try {
      await deleteGroup(group.id);
      notify.success(`Group "${group.name}" deleted.`, { id: "group-delete" });
    } catch (err) {
      notify.apiError(err, "Could not delete group. Try again.", { id: "group-delete-error" });
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading structure…</p>;
  }

  const { hierarchy } = hub;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Grades & groups</h1>
        <p className="text-sm text-muted-foreground">
          Academic structure: grade levels → class groups with students, teachers, and schedules
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Create grade level" subtitle="e.g. 1st Year, 2nd Year">
          <form className="flex gap-2" onSubmit={onCreateGrade}>
            <Input
              placeholder="Grade name"
              value={gradeName}
              onChange={(e) => setGradeName(e.target.value)}
              disabled={isOffline}
            />
            <Button type="submit" disabled={isOffline || busy || !gradeName.trim()}>
              <Plus className="mr-1 h-4 w-4" /> Add
            </Button>
          </form>
        </Panel>
        <Panel title="Create group / class" subtitle="Assign under a grade">
          <form className="space-y-2" onSubmit={onCreateGroup}>
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={selectedGradeId}
              onChange={(e) => setSelectedGradeId(e.target.value)}
              disabled={isOffline}
            >
              <option value="">Under school root</option>
              {hierarchy.grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <Input
                placeholder="Group A"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                disabled={isOffline}
              />
              <Button type="submit" disabled={isOffline || busy || !groupName.trim()}>
                Add group
              </Button>
            </div>
          </form>
        </Panel>
      </div>

      {hierarchy.grades.map((grade) => (
        <Panel key={grade.id} title={grade.name} subtitle={`${grade.groups.length} group(s)`}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {grade.groups.map((group) => (
              <GroupCard
                key={group.id}
                group={group}
                sector={sector}
                workspaceId={workspaceId}
                isOffline={isOffline}
                onDelete={onDeleteGroup}
              />
            ))}
            {grade.groups.length === 0 && (
              <p className="text-sm text-muted-foreground col-span-full">
                No groups in this grade yet.
              </p>
            )}
          </div>
        </Panel>
      ))}

      {hierarchy.unassignedGroups.length > 0 && (
        <Panel title="Groups (direct)" subtitle="Not under a grade level">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {hierarchy.unassignedGroups.map((group) => (
              <GroupCard
                key={group.id}
                group={group}
                sector={sector}
                workspaceId={workspaceId}
                isOffline={isOffline}
                onDelete={onDeleteGroup}
                compact
              />
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
