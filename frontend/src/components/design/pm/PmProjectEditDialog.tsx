import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type DesignPmProjectListItem } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PROJECT_TYPES = [
  "branding",
  "social_media",
  "marketing_campaign",
  "uiux",
  "video",
  "web_design",
  "full_agency",
] as const;

export function PmProjectEditDialog({
  workspaceId,
  project,
  open,
  onOpenChange,
  onSaved,
}: {
  workspaceId: string;
  project: DesignPmProjectListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    projectName: "",
    description: "",
    projectType: "full_agency",
    priority: "medium",
    status: "planning",
    clientId: "",
    dueDate: "",
    startDate: "",
    tags: "",
    marketingManagerId: "",
    socialMediaManagerId: "",
    graphicDesignerIds: "" as string,
  });

  const clientsQuery = useQuery({
    queryKey: ["pm-clients", workspaceId],
    queryFn: () => api.designPm.listClients(workspaceId),
    enabled: open,
  });

  const hubQuery = useQuery({
    queryKey: ["design-pm-hub", workspaceId],
    queryFn: () => api.designPm.getHub(workspaceId),
    enabled: open,
  });

  const members = hubQuery.data?.members ?? [];

  useEffect(() => {
    if (!project || !open) return;
    setForm({
      projectName: project.name ?? "",
      description: project.description ?? "",
      projectType: project.projectType ?? "full_agency",
      priority: project.priority ?? "medium",
      status: project.status ?? "planning",
      clientId: project.clientId ?? "",
      dueDate: project.dueDate ? project.dueDate.slice(0, 10) : "",
      startDate: project.startDate ? project.startDate.slice(0, 10) : "",
      tags: (project.tags ?? []).join(", "),
      marketingManagerId: project.marketingManagerId ?? "",
      socialMediaManagerId: project.socialMediaManagerId ?? "",
      graphicDesignerIds: (project.graphicDesignerIds ?? []).join(","),
    });
  }, [project, open]);

  async function handleSave() {
    if (!project?.id || !form.projectName.trim()) return;
    setSaving(true);
    try {
      await api.designPm.updateProject(workspaceId, project.id, {
        projectName: form.projectName.trim(),
        name: form.projectName.trim(),
        description: form.description,
        projectType: form.projectType,
        priority: form.priority,
        status: form.status,
        clientId: form.clientId || undefined,
        dueDate: form.dueDate || undefined,
        startDate: form.startDate || undefined,
        tags: form.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        marketingManagerId: form.marketingManagerId || undefined,
        socialMediaManagerId: form.socialMediaManagerId || undefined,
        graphicDesignerIds: form.graphicDesignerIds
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean),
      });
      onSaved();
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Edit project</SheetTitle>
        </SheetHeader>
        <div className="space-y-4">
          <div>
            <Label>Name</Label>
            <Input
              value={form.projectName}
              onChange={(e) => setForm((f) => ({ ...f, projectName: e.target.value }))}
            />
          </div>
          <div>
            <Label>Description</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Status</Label>
              <Select
                value={form.status}
                onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["planning", "active", "review", "completed"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Priority</Label>
              <Select
                value={form.priority}
                onValueChange={(v) => setForm((f) => ({ ...f, priority: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["low", "medium", "high", "urgent"].map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Client</Label>
            <Select
              value={form.clientId || "_none"}
              onValueChange={(v) => setForm((f) => ({ ...f, clientId: v === "_none" ? "" : v }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Client" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">None</SelectItem>
                {(clientsQuery.data?.clients ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.companyName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Start date</Label>
              <Input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
              />
            </div>
            <div>
              <Label>Due date</Label>
              <Input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <Label>Tags (comma-separated)</Label>
            <Input
              value={form.tags}
              onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
            />
          </div>
          {members.length > 0 ? (
            <>
              <div>
                <Label>Marketing manager</Label>
                <Select
                  value={form.marketingManagerId || "_none"}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, marketingManagerId: v === "_none" ? "" : v }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">Unassigned</SelectItem>
                    {members.map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Social media manager</Label>
                <Select
                  value={form.socialMediaManagerId || "_none"}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, socialMediaManagerId: v === "_none" ? "" : v }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">Unassigned</SelectItem>
                    {members.map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : null}
          <Button className="w-full" disabled={saving} onClick={() => void handleSave()}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
