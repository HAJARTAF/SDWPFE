import { Link } from "@tanstack/react-router";
import { ChevronsUpDown, LayoutGrid } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { WorkspaceWithAccess } from "@/lib/api";
import type { SectorId } from "@/modules/sectors/types";
import { filterVisibleWorkspaces } from "@/lib/workspaceNav";
import type { User } from "@/lib/api";

type Props = {
  sector: SectorId;
  currentWorkspaceId?: string;
  workspaces: WorkspaceWithAccess[];
  user: User | null;
  currentWorkspaceName?: string;
};

export function WorkspaceSwitcher({
  sector,
  currentWorkspaceId,
  workspaces,
  user,
  currentWorkspaceName,
}: Props) {
  const visible = filterVisibleWorkspaces(workspaces, user);
  const current = visible.find((w) => w.workspace.id === currentWorkspaceId);

  if (visible.length === 0) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link to="/app">
          <LayoutGrid className="mr-2 h-4 w-4" />
          Mes workspaces
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="max-w-[220px] gap-2">
          <LayoutGrid className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {currentWorkspaceName ?? current?.workspace.name ?? "Workspace"}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Changer de workspace</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {visible.map(({ workspace, access }) => (
          <DropdownMenuItem key={workspace.id} asChild>
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "overview", ws: workspace.id }}
              className="flex flex-col items-start gap-0.5"
            >
              <span className="font-medium">{workspace.name}</span>
              <span className="text-xs text-muted-foreground">{access.roleLabel}</span>
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/app">Tous mes workspaces</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
