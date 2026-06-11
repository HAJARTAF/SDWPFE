import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Plus } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/dashboard/widgets";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { customSectorWriteAllowed } from "@/modules/custom/customWriteAccess";

const RESOURCE_TYPES = [
  "creative",
  "development",
  "documentation",
  "client",
  "delivery",
  "marketing",
  "research",
  "assets",
  "meeting",
  "other",
] as const;

export function CustomResources({
  workspaceId,
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const queryClient = useQueryClient();
  const { hub } = useCustomProductivity(workspaceId);
  const canAddResource = customSectorWriteAllowed(workspaceContext, previewRole, "docsWrite");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState<string>("development");
  const [projectId, setProjectId] = useState("");
  const [saving, setSaving] = useState(false);

  const resQuery = useQuery({
    queryKey: ["custom-resources", workspaceId],
    queryFn: () => api.customProductivity.listResources(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const resources = resQuery.data?.resources ?? [];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || !url.trim()) {
      toast.error("URL is required");
      return;
    }
    setSaving(true);
    try {
      await api.customProductivity.createResource(workspaceId, {
        title: title.trim() || url.trim(),
        url: url.trim(),
        type,
        projectId: projectId || undefined,
        visibility: "workspace",
      });
      toast.success("Resource added");
      setOpen(false);
      setTitle("");
      setUrl("");
      void queryClient.invalidateQueries({ queryKey: ["custom-resources", workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ["custom-hub", workspaceId] });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not add resource");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Resources & links</h1>
          <p className="text-sm text-muted-foreground">
            Figma, Drive, GitHub, Notion, and shared delivery links in one place.
          </p>
        </div>
        {workspaceId && canAddResource ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Add link
          </Button>
        ) : null}
      </div>

      <Panel title="Resource gate" subtitle={`${resources.length} links`}>
        {resources.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No resources yet.</p>
        ) : (
          <ul className="space-y-2">
            {resources.map((r) => (
              <li
                key={r.id}
                className="flex items-center gap-3 rounded-lg border border-border/60 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{r.title}</p>
                  <p className="text-xs text-muted-foreground truncate">{r.url}</p>
                </div>
                <Badge variant="secondary" className="shrink-0 capitalize">
                  {r.type ?? "other"}
                </Badge>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-primary hover:opacity-80"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <form onSubmit={handleSubmit}>
            <SheetHeader>
              <SheetTitle>Add resource link</SheetTitle>
            </SheetHeader>
            <div className="mt-6 space-y-4">
              <div className="space-y-1">
                <Label>Title</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="API docs"
                />
              </div>
              <div className="space-y-1">
                <Label>URL</Label>
                <Input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                >
                  {RESOURCE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Project</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                >
                  <option value="">Workspace-wide</option>
                  {hub.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <SheetFooter className="mt-6">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Add resource"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
