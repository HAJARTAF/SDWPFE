import type { Tenant, WorkspaceRole, WorkspaceType } from "@/lib/api";
import { normalizeSectorId } from "./registry";

export type TenantSector = Tenant["sector"];

export interface InviteRoleOption {
  value: WorkspaceRole;
  label: string;
  /** Shown under the dropdown so admins pick the right profile for this org. */
  description: string;
}

function isEducationCohortType(type: WorkspaceType | undefined) {
  return type === "class" || type === "grade" || type === "group";
}

/**
 * Workspace roles offered in the invite modal depend on:
 * 1. The tenant's sector (set when the company is created).
 * 2. The selected workspace's type (department vs class, etc.).
 *
 * This mirrors how real orgs think: an education "class" invites Teachers /
 * Students; a startup team invites leads and contributors, not students.
 */
export function getInviteRoleOptions(
  sector: TenantSector,
  workspaceType: WorkspaceType | undefined,
): InviteRoleOption[] {
  const normalizedSector = normalizeSectorId(sector);
  switch (normalizedSector) {
    case "education": {
      if (isEducationCohortType(workspaceType)) {
        return [
          {
            value: "teacher",
            label: "Teacher",
            description: "Teach this class — assignments, grades, attendance.",
          },
          {
            value: "student",
            label: "Student",
            description: "Enrolled learner — schedule, assignments, grades.",
          },
        ];
      }
      return [
        {
          value: "manager",
          label: "Department head",
          description: "Lead programs, teachers, and classes under this unit.",
        },
        {
          value: "teacher",
          label: "Teacher",
          description: "Teaching staff attached to this department or school.",
        },
        {
          value: "student",
          label: "Student",
          description: "Enrolled learner with class-level access.",
        },
      ];
    }
    case "startup":
      return [
        {
          value: "manager",
          label: "Team leader",
          description: "Own delivery, planning, and team access (max 4 members per workspace).",
        },
        {
          value: "member",
          label: "Member",
          description: "Build, review, and ship work.",
        },
        {
          value: "viewer",
          label: "Client",
          description:
            "Read-only project progress, roadmap, KPIs, and reports. Clients do not count toward the 4-member team limit.",
        },
      ];
    case "hr":
      return [
        {
          value: "manager",
          label: "HR Manager",
          description:
            "Full HR access — employees, payroll, leave, recruitment, documents, and analytics.",
        },
        {
          value: "member",
          label: "Employee",
          description: "Self-service — attendance, salary, leave requests, documents, and profile.",
        },
      ];
    case "custom":
      return [
        {
          value: "manager",
          label: "Team leader",
          description: "Own delivery, planning, and team access.",
        },
        {
          value: "member",
          label: "Member",
          description: "Build, review, and ship work.",
        },
        {
          value: "viewer",
          label: "Viewer",
          description: "Read-only progress and files.",
        },
      ];
    default: {
      const _x: never = normalizedSector;
      return _x;
    }
  }
}
