import { PmPendingApprovals } from "./PmPendingApprovals";
import type { DesignApprovalItem } from "@/lib/api";

export function PmRevisionQueue({
  items,
  onSelect,
}: {
  items: DesignApprovalItem[];
  onSelect: (id: string) => void;
}) {
  return (
    <div>
      <p className="text-sm text-muted-foreground mb-4">
        Work sent back for changes — follow up with creators.
      </p>
      <PmPendingApprovals items={items} onSelect={onSelect} />
    </div>
  );
}
