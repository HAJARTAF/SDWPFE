import { useState } from "react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  useDesignTeamWorkflow,
  useDesignFoundationMutations,
} from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignWorkflow({ workspaceId }: { workspaceId?: string }) {
  const { data, isLoading, isError, error } = useDesignTeamWorkflow(workspaceId);
  const mutations = useDesignFoundationMutations(workspaceId ?? "");
  const [notes, setNotes] = useState("");
  const [hours, setHours] = useState("0");

  if (!workspaceId) return <DesignEmpty title="No workspace selected" />;
  if (isLoading) return <DesignLoading />;
  if (isError) return <DesignError message={error?.message ?? "Failed to load workflow"} />;

  const logs = data?.logs ?? [];

  async function submitLog(e: React.FormEvent) {
    e.preventDefault();
    await mutations.createDailyWorkflow.mutateAsync({
      notes,
      workedHours: Number(hours) || 0,
      progressPercentage: 0,
      blockers: [],
      completedTasks: [],
      inProgressTasks: [],
    });
    setNotes("");
    setHours("0");
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Daily workflow</h1>

      <Panel>
        <h2 className="mb-3 text-sm font-medium">Log today&apos;s progress</h2>
        <form onSubmit={submitLog} className="space-y-3">
          <Textarea
            placeholder="What did you accomplish? Any blockers?"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex gap-2">
            <Input
              type="number"
              min={0}
              step={0.5}
              placeholder="Hours"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="w-28"
            />
            <Button type="submit" disabled={mutations.createDailyWorkflow.isPending}>
              Save log
            </Button>
          </div>
        </form>
      </Panel>

      <Panel>
        <h2 className="mb-3 text-sm font-medium">Team logs (today)</h2>
        {logs.length === 0 ? (
          <DesignEmpty title="No logs for this day" description="Be the first to log progress." />
        ) : (
          <ul className="space-y-3 text-sm">
            {logs.map((log) => (
              <li key={log.id} className="rounded-md border border-border/50 p-3">
                <p className="font-medium">{log.workedHours ?? 0}h — {log.progressPercentage ?? 0}%</p>
                <p className="text-muted-foreground">{log.notes || "No notes"}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
