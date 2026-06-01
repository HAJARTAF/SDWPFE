import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { School } from "lucide-react";
import type { AdminHierarchy } from "@/lib/api";
import { cn } from "@/lib/utils";

export type ClassOption = { id: string; name: string; gradeName?: string };

export function flattenClassOptions(hierarchy: AdminHierarchy): ClassOption[] {
  const out: ClassOption[] = [];
  for (const g of hierarchy.unassignedGroups) {
    out.push({ id: g.id, name: g.name });
  }
  for (const grade of hierarchy.grades) {
    for (const group of grade.groups) {
      out.push({ id: group.id, name: group.name, gradeName: grade.name });
    }
  }
  return out;
}

export function AdminWorkspaceSelector({
  hierarchy,
  sector,
  departmentWorkspaceId,
  selectedGroupId,
  onSelectGroup,
  className,
}: {
  hierarchy: AdminHierarchy;
  sector: string;
  departmentWorkspaceId?: string;
  selectedGroupId?: string | null;
  onSelectGroup?: (groupId: string | null) => void;
  className?: string;
}) {
  const classes = useMemo(() => flattenClassOptions(hierarchy), [hierarchy]);
  const selected = classes.find((c) => c.id === selectedGroupId);

  return (
    <div className={cn("flex flex-wrap items-end gap-3", className)}>
      <div className="min-w-[200px] flex-1">
        <label className="text-xs font-medium text-muted-foreground">
          Active class / workspace
        </label>
        <select
          className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={selectedGroupId ?? ""}
          onChange={(e) => onSelectGroup?.(e.target.value || null)}
        >
          <option value="">All classes (department view)</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.gradeName ? `${c.gradeName} · ` : ""}
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {selected && departmentWorkspaceId ? (
        <Link
          to="/dashboard/$sector"
          params={{ sector }}
          search={{ view: "group-dashboard", ws: departmentWorkspaceId, groupId: selected.id }}
          className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm transition-colors hover:bg-muted"
        >
          <School className="h-4 w-4 text-[var(--sector-primary)]" />
          Open class dashboard
        </Link>
      ) : null}
    </div>
  );
}
