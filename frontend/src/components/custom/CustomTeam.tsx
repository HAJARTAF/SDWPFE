import { UserPlus } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import { Link } from "@tanstack/react-router";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { customSectorWriteAllowed } from "@/modules/custom/customWriteAccess";

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
  manager: "Admin",
  teacher: "Member",
  student: "Guest",
};

export function CustomTeam({
  workspaceId,
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const { hub } = useCustomProductivity(workspaceId);
  const members = hub.members;
  const canInvite = customSectorWriteAllowed(workspaceContext, previewRole, "inviteMembers");

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
          <p className="text-sm text-muted-foreground">
            Invite members, assign roles, collaborate in real time
          </p>
        </div>
        {canInvite ? (
          <Button size="sm" variant="outline" asChild>
            <Link to="/app">
              <UserPlus className="mr-2 h-4 w-4" /> Invite via workspace
            </Link>
          </Button>
        ) : null}
      </div>

      <Panel title={`${members.length} members`} subtitle="Owner · Admin · Member · Guest">
        {members.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No members in this workspace yet. Invite people from the workspace hub.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {members.map((m) => (
              <li key={m.userId} className="flex items-center justify-between py-3 first:pt-0">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold"
                    style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
                  >
                    {m.name
                      .split(" ")
                      .map((w) => w[0])
                      .join("")
                      .slice(0, 2)}
                  </div>
                  <div>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-muted-foreground">{m.email}</p>
                  </div>
                </div>
                <Badge variant="secondary">{ROLE_LABELS[m.workspaceRole] ?? m.workspaceRole}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
