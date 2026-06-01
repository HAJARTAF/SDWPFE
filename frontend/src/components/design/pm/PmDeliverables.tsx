import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { usePmHub } from "@/modules/design/usePmHub";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";

export function PmDeliverables({ workspaceId }: { workspaceId?: string }) {
  const { hub, isOffline, refresh } = usePmHub(workspaceId);
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const deliverablesQuery = useQuery({
    queryKey: ["pm-deliverables", workspaceId],
    queryFn: () => api.designPm.listDeliverables(workspaceId!),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  if (deliverablesQuery.isLoading) return <PmLoading />;
  const items = deliverablesQuery.data?.deliverables ?? hub.deliverables;

  async function handleAdd() {
    if (!workspaceId || !title.trim() || !projectId) {
      toast.error("Title and project are required");
      return;
    }
    setSaving(true);
    try {
      await api.designPm.createDeliverable(workspaceId, {
        title: title.trim(),
        projectId,
        fileUrl,
        kind: "other",
      });
      toast.success("Deliverable added");
      setTitle("");
      setFileUrl("");
      await deliverablesQuery.refetch();
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add deliverable");
    } finally {
      setSaving(false);
    }
  }

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <h1 className="text-2xl font-semibold">Files & deliverables</h1>
      {!isOffline && hub.projects.length > 0 && (
        <Panel title="Add deliverable">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Project</Label>
              <Select
                value={projectId || "_"}
                onValueChange={(v) => setProjectId(v === "_" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent>
                  {hub.projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Label>File URL</Label>
              <Input
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="https://…"
              />
            </div>
          </div>
          <Button className="mt-3" size="sm" disabled={saving} onClick={() => void handleAdd()}>
            <Plus className="mr-2 h-4 w-4" /> Add deliverable
          </Button>
        </Panel>
      )}
      <Panel title={`${items.length} deliverables`}>
        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No deliverables yet. Upload links or files per project.
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium">{d.title}</p>
                  {d.fileUrl ? (
                    <a
                      href={d.fileUrl}
                      className="text-xs text-[var(--sector-primary)]"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open file
                    </a>
                  ) : null}
                </div>
                <Badge variant="outline">{d.approvalStatus ?? "draft"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </PmPage>
  );
}
