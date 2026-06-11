import { useEffect, useState } from "react";
import { LayoutGrid, Plus } from "lucide-react";
import { api, type CustomWidget } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { customSectorWriteAllowed } from "@/modules/custom/customWriteAccess";
import { cn } from "@/lib/utils";

const WIDGET_TYPES = [
  { type: "tasks_summary", label: "Tasks summary" },
  { type: "calendar_preview", label: "Calendar preview" },
  { type: "activity", label: "Activity feed" },
  { type: "chart", label: "Productivity chart" },
] as const;

const DEFAULT_DEMO_WIDGETS: CustomWidget[] = [
  { widgetType: "tasks_summary", title: "Tasks summary", layout: { x: 0, y: 0, w: 2, h: 1 } },
  { widgetType: "chart", title: "Productivity chart", layout: { x: 2, y: 0, w: 2, h: 1 } },
];

function WidgetBody({
  widget,
  hub,
}: {
  widget: CustomWidget;
  hub: ReturnType<typeof useCustomProductivity>["hub"];
}) {
  switch (widget.widgetType) {
    case "tasks_summary":
      return (
        <div className="grid grid-cols-2 gap-2 text-center">
          <div>
            <p className="text-2xl font-semibold">{hub.stats.tasksCompleted}</p>
            <p className="text-xs text-muted-foreground">Done</p>
          </div>
          <div>
            <p className="text-2xl font-semibold">{hub.stats.tasksDueSoon}</p>
            <p className="text-xs text-muted-foreground">Due soon</p>
          </div>
        </div>
      );
    case "calendar_preview":
      return hub.upcomingEvents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No events scheduled</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {hub.upcomingEvents.slice(0, 3).map((e) => (
            <li key={e.id} className="truncate">
              {e.title}
            </li>
          ))}
        </ul>
      );
    case "activity":
      return hub.activities.length === 0 ? (
        <p className="text-sm text-muted-foreground">No recent activity</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {hub.activities.slice(0, 4).map((a, i) => (
            <li key={i} className="truncate text-muted-foreground">
              {a.actorName ? (
                <span className="font-medium text-foreground">{a.actorName}: </span>
              ) : null}
              {a.title}
            </li>
          ))}
        </ul>
      );
    case "chart":
    default:
      return <AnalyticsChart title="" subtitle="" data={hub.chartData} primaryLabel="Done" />;
  }
}

export function CustomWidgets({
  workspaceId,
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const { hub, isOffline, refresh } = useCustomProductivity(workspaceId);
  const canEditWidgets = customSectorWriteAllowed(workspaceContext, previewRole, "tasksWrite");
  const [widgets, setWidgets] = useState<CustomWidget[]>([]);
  const [addingType, setAddingType] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "error" | "info"; message: string } | null>(
    null,
  );

  useEffect(() => {
    if (isOffline) {
      setWidgets(hub.widgets.length > 0 ? hub.widgets : DEFAULT_DEMO_WIDGETS);
      return;
    }
    setWidgets(hub.widgets);
  }, [hub.widgets, isOffline]);

  const availableTypes = WIDGET_TYPES.filter(
    (w) => !widgets.some((widget) => widget.widgetType === w.type),
  );

  async function addWidget(type: string) {
    if (!canEditWidgets) return;

    const label = WIDGET_TYPES.find((w) => w.type === type)?.label ?? type;
    if (widgets.some((w) => w.widgetType === type)) {
      setFeedback({ kind: "info", message: `${label} is already on your dashboard below.` });
      return;
    }

    setFeedback(null);
    const layout = { x: 0, y: widgets.length, w: 2, h: 1 };
    const optimistic: CustomWidget = { widgetType: type, title: label, layout };

    if (!workspaceId || isOffline) {
      setWidgets((prev) => [...prev, optimistic]);
      setFeedback({ kind: "info", message: `${label} added (demo mode).` });
      return;
    }

    setAddingType(type);
    try {
      const { widget } = await api.customProductivity.addWidget(workspaceId, {
        widgetType: type,
        title: label,
        layout,
      });
      setWidgets((prev) => [...prev, widget]);
      setFeedback({ kind: "info", message: `${label} added to your dashboard.` });
      await refresh();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not add widget. Check you are logged in.";
      setFeedback({ kind: "error", message });
    } finally {
      setAddingType(null);
    }
  }

  async function removeWidget(target: CustomWidget) {
    if (!canEditWidgets) return;
    const next = widgets.filter((w) =>
      target.id ? w.id !== target.id : w.widgetType !== target.widgetType,
    );
    setFeedback(null);

    if (!workspaceId || isOffline) {
      setWidgets(next);
      return;
    }

    try {
      const { widgets: saved } = await api.customProductivity.saveWidgets(workspaceId, next);
      setWidgets(saved);
      await refresh();
      setFeedback({ kind: "info", message: "Widget removed." });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not remove widget.";
      setFeedback({ kind: "error", message });
    }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Add, move, and resize widgets — personalize your layout
          </p>
        </div>
        {canEditWidgets ? (
          <div className="flex flex-col items-end gap-2">
            {availableTypes.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {availableTypes.map((w) => (
                  <Button
                    key={w.type}
                    size="sm"
                    variant="outline"
                    disabled={addingType !== null}
                    onClick={() => void addWidget(w.type)}
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    {addingType === w.type ? "Adding…" : w.label}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                All widget types are on your dashboard.
              </p>
            )}
          </div>
        ) : null}
      </div>

      {feedback ? (
        <p
          className={cn(
            "text-sm",
            feedback.kind === "error" ? "text-destructive" : "text-muted-foreground",
          )}
          role="status"
        >
          {feedback.message}
        </p>
      ) : null}

      {widgets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <LayoutGrid className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No widgets yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Use the buttons above to add Tasks summary, Calendar, Activity, or Productivity chart.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {widgets.map((widget, idx) => (
            <Panel
              key={widget.id ?? `${widget.widgetType}-${idx}`}
              title={widget.title ?? widget.widgetType}
              className={cn("transition-all", widget.layout.w >= 2 && "md:col-span-2")}
              action={
                canEditWidgets ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs text-muted-foreground"
                    onClick={() => void removeWidget(widget)}
                  >
                    Remove
                  </Button>
                ) : undefined
              }
            >
              <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                <LayoutGrid className="h-3 w-3" />
                Drag & resize — coming in next release
              </div>
              <WidgetBody widget={widget} hub={hub} />
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
