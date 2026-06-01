import { useMemo, useState } from "react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminEducation } from "@/modules/education/admin/useAdminEducation";
import { api } from "@/lib/api";

type AudienceTargetType =
  | "all"
  | "students"
  | "teachers"
  | "parents"
  | "managers"
  | "grade"
  | "group";

type AudienceTarget = { type: AudienceTargetType; workspaceId?: string };

const ROLE_OPTIONS: { type: AudienceTargetType; label: string }[] = [
  { type: "all", label: "Entire school" },
  { type: "students", label: "All students" },
  { type: "teachers", label: "All teachers" },
  { type: "parents", label: "All parents" },
  { type: "managers", label: "Department leads" },
];

function targetKey(t: AudienceTarget) {
  return t.workspaceId ? `${t.type}:${t.workspaceId}` : t.type;
}

function toggleTarget(list: AudienceTarget[], t: AudienceTarget): AudienceTarget[] {
  const key = targetKey(t);
  const exists = list.some((x) => targetKey(x) === key);
  if (t.type === "all") {
    return exists ? [] : [{ type: "all" }];
  }
  const withoutAll = list.filter((x) => x.type !== "all");
  if (exists) return withoutAll.filter((x) => targetKey(x) !== key);
  return [...withoutAll, t];
}

function hasTarget(list: AudienceTarget[], t: AudienceTarget) {
  return list.some((x) => targetKey(x) === targetKey(t));
}

function AudienceCheckbox({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-sm hover:bg-muted/40"
    >
      <input
        id={id}
        type="checkbox"
        className="h-4 w-4 rounded border-input"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export function AdminAnnouncements({ workspaceId }: { workspaceId?: string }) {
  const { hub, isOffline, refresh } = useAdminEducation(workspaceId);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [pinned, setPinned] = useState(false);
  const [targets, setTargets] = useState<AudienceTarget[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hierarchy = hub.hierarchy;
  const entireSchool = hasTarget(targets, { type: "all" });

  const allGroups = useMemo(() => {
    const fromGrades = hierarchy.grades.flatMap((g) =>
      g.groups.map((gr) => ({ ...gr, gradeName: g.name })),
    );
    const orphans = hierarchy.unassignedGroups.map((g) => ({
      ...g,
      gradeName: "Other",
    }));
    return [...fromGrades, ...orphans];
  }, [hierarchy]);

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || isOffline || !title || !content) return;
    if (!targets.length) {
      setError("Select at least one audience.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await api.adminEducation.createAnnouncement(workspaceId, {
        title,
        content,
        pinned,
        audienceTargets: targets,
      });
      setTitle("");
      setContent("");
      setTargets([]);
      setPinned(false);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Announcements</h1>
        <p className="text-sm text-muted-foreground">
          Choose who can see each post — roles, grades, or specific classes. Only selected audiences
          will see it.
        </p>
      </div>
      <Panel title="Publish" subtitle="School-wide communications">
        <form className="space-y-4 max-w-2xl" onSubmit={publish}>
          <Input
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            disabled={isOffline}
          />

          <div className="space-y-2">
            <p className="text-sm font-medium">Audience</p>
            <p className="text-xs text-muted-foreground">
              Select one or more. Combine categories (e.g. teachers + Class 3A) — anyone matching
              any selection will see the announcement.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {ROLE_OPTIONS.map((opt) => (
                <AudienceCheckbox
                  key={opt.type}
                  id={`aud-${opt.type}`}
                  label={opt.label}
                  checked={hasTarget(targets, { type: opt.type })}
                  disabled={isOffline || (entireSchool && opt.type !== "all")}
                  onChange={() => setTargets((prev) => toggleTarget(prev, { type: opt.type }))}
                />
              ))}
            </div>
          </div>

          {!entireSchool && hierarchy.grades.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Grades</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {hierarchy.grades.map((grade) => (
                  <AudienceCheckbox
                    key={grade.id}
                    id={`grade-${grade.id}`}
                    label={grade.name}
                    checked={hasTarget(targets, { type: "grade", workspaceId: grade.id })}
                    disabled={isOffline}
                    onChange={() =>
                      setTargets((prev) =>
                        toggleTarget(prev, { type: "grade", workspaceId: grade.id }),
                      )
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {!entireSchool && allGroups.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Classes / groups</p>
              <div className="max-h-48 overflow-y-auto grid gap-2 sm:grid-cols-2">
                {allGroups.map((group) => (
                  <AudienceCheckbox
                    key={group.id}
                    id={`group-${group.id}`}
                    label={group.gradeName ? `${group.gradeName} — ${group.name}` : group.name}
                    checked={hasTarget(targets, { type: "group", workspaceId: group.id })}
                    disabled={isOffline}
                    onChange={() =>
                      setTargets((prev) =>
                        toggleTarget(prev, { type: "group", workspaceId: group.id }),
                      )
                    }
                  />
                ))}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              disabled={isOffline}
            />
            Pin to top
          </label>

          <textarea
            className="min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="Message body"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
            disabled={isOffline}
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" disabled={isOffline || saving}>
            {saving ? "Publishing…" : "Publish"}
          </Button>
        </form>
      </Panel>
      <Panel title="Recent" subtitle="Latest posts">
        <ul className="space-y-3">
          {hub.stats.recentAnnouncements.map((a) => (
            <li key={a.id} className="rounded-lg border border-border/60 p-3 text-sm">
              <p className="font-medium">{a.title}</p>
              <p className="text-xs text-muted-foreground">
                Audience: {a.audienceSummary ?? a.audience ?? "all"}
              </p>
              <p className="mt-1 text-muted-foreground">{a.content}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
