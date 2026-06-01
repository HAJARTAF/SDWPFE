import { ChevronDown, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { ParentChildLink } from "@/modules/education/parent/types";
import { cn } from "@/lib/utils";

export function ParentChildSelector({
  children,
  selectedId,
  onSelect,
  className,
}: {
  children: ParentChildLink[];
  selectedId: string;
  onSelect: (id: string) => void;
  className?: string;
}) {
  const active = children.find((c) => c.id === selectedId) ?? children[0];

  if (children.length <= 1) {
    return (
      <div
        className={cn(
          "flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm",
          className,
        )}
      >
        <User className="h-4 w-4 text-muted-foreground" />
        <span className="font-medium">{active?.name ?? "Child"}</span>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className={cn("gap-2", className)}>
          <User className="h-4 w-4" />
          <span className="font-medium">{active?.name}</span>
          <ChevronDown className="h-4 w-4 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {children.map((c) => (
          <DropdownMenuItem
            key={c.id}
            onClick={() => onSelect(c.id)}
            className={cn(c.id === selectedId && "bg-muted")}
          >
            <div>
              <p className="font-medium">{c.name}</p>
              <p className="text-xs text-muted-foreground">{c.relationship ?? "Child"}</p>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
