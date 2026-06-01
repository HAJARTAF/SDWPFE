import { ParentChildSelector } from "./ParentChildSelector";
import type { ParentChildLink } from "@/modules/education/parent/types";

export function ParentPageHeader({
  title,
  subtitle,
  children,
  selectedId,
  onSelectChild,
}: {
  title: string;
  subtitle: string;
  children: ParentChildLink[];
  selectedId: string;
  onSelectChild: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      <ParentChildSelector children={children} selectedId={selectedId} onSelect={onSelectChild} />
    </div>
  );
}
