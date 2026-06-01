import { Link } from "@tanstack/react-router";
import { AlertTriangle, Info, Sparkles, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { MarketingHub } from "@/lib/api";
import { cn } from "@/lib/utils";

const SEVERITY_ICON = {
  high: AlertTriangle,
  medium: AlertTriangle,
  low: Info,
  info: Sparkles,
};

const SEVERITY_CLASS = {
  high: "border-red-500/30 bg-red-500/5",
  medium: "border-amber-500/30 bg-amber-500/5",
  low: "border-border",
  info: "border-[var(--sector-primary)]/20 bg-[var(--sector-primary)]/5",
};

export function MkInsights({
  hub,
  workspaceId,
  sector,
  compact,
}: {
  hub: MarketingHub;
  workspaceId?: string;
  sector: string;
  compact?: boolean;
}) {
  const insights = hub.insights ?? [];
  if (!insights.length) {
    return compact ? null : (
      <p className="text-sm text-muted-foreground">No insights right now — metrics look stable.</p>
    );
  }

  return (
    <div className={cn("space-y-2", compact ? "" : "space-y-3")}>
      {!compact && (
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-[var(--sector-primary)]" />
          <h3 className="font-semibold">Smart insights</h3>
        </div>
      )}
      {insights.slice(0, compact ? 4 : 8).map((ins) => {
        const Icon = SEVERITY_ICON[ins.severity] ?? Info;
        const content = (
          <div
            className={cn(
              "rounded-lg border p-3 transition-colors",
              SEVERITY_CLASS[ins.severity],
              ins.action && "hover:border-[var(--sector-primary)]/40 cursor-pointer",
            )}
          >
            <div className="flex gap-3">
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 mt-0.5",
                  ins.severity === "high"
                    ? "text-red-600"
                    : ins.severity === "medium"
                      ? "text-amber-600"
                      : "text-[var(--sector-primary)]",
                )}
              />
              <div className="min-w-0">
                <p className="text-sm font-medium">{ins.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{ins.message}</p>
                {!compact && (
                  <Badge variant="outline" className="mt-2 text-[10px] capitalize">
                    {ins.type.replace(/_/g, " ")}
                  </Badge>
                )}
              </div>
            </div>
          </div>
        );
        if (ins.action && workspaceId) {
          return (
            <Link
              key={ins.id}
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: ins.action, ws: workspaceId }}
            >
              {content}
            </Link>
          );
        }
        return <div key={ins.id}>{content}</div>;
      })}
    </div>
  );
}
