import type { LucideIcon } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";

/** Shared empty-state for sidebar modules not yet implemented for a sector. */
export function SectorPlaceholder({
  title,
  icon: Icon,
  description,
}: {
  title: string;
  icon?: LucideIcon;
  description?: string;
}) {
  if (Icon) {
    return (
      <>
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        </div>
        <Panel className="py-16">
          <div className="flex flex-col items-center justify-center text-center">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-xl"
              style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
            >
              <Icon className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">{title}</h3>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">
              {description ??
                "This module is part of the workspace and will connect to the API when enabled for your tenant."}
            </p>
          </div>
        </Panel>
      </>
    );
  }

  return (
    <Panel className="py-16">
      <p className="text-center text-muted-foreground">
        {title} — {description ?? "connected to your workspace when available."}
      </p>
    </Panel>
  );
}
