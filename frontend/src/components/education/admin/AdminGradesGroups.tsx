import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, School, Users } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAdminEducation } from "@/modules/education/admin/useAdminEducation";
import { format } from "date-fns";

export function AdminGradesGroups({
  workspaceId,
  sector,
}: {
  workspaceId?: string;
  sector: string;
}) {
  const { hub, isOffline, isLoading, createGrade, createGroup } = useAdminEducation(workspaceId);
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
              <Link
                key={group.id}
                to="/dashboard/$sector"
                params={{ sector }}
                search={{ view: "group-dashboard", ws: workspaceId, groupId: group.id }}
                className="block rounded-xl border border-border bg-card p-4 transition-shadow hover:shadow-md"
              >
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
                {group.nextClass && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Next: {group.nextClass.title}
                    {group.nextClass.startAt
                      ? ` · ${format(new Date(group.nextClass.startAt), "MMM d")}`
                      : ""}
                  </p>
                )}
              </Link>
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
              <Link
                key={group.id}
                to="/dashboard/$sector"
                params={{ sector }}
                search={{ view: "group-dashboard", ws: workspaceId, groupId: group.id }}
                className="rounded-xl border border-border p-4 hover:bg-accent/50"
              >
                <p className="font-medium">{group.name}</p>
                <p className="text-xs text-muted-foreground">{group.studentCount} students</p>
              </Link>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
