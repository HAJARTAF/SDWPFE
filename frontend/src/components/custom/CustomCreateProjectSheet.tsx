import { useState } from "react";
import { Plus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const COLOR_PRESETS = [
  { label: "Violet", value: "oklch(0.55 0.12 280)" },
  { label: "Blue", value: "oklch(0.55 0.14 250)" },
  { label: "Teal", value: "oklch(0.55 0.12 200)" },
  { label: "Green", value: "oklch(0.55 0.14 145)" },
  { label: "Amber", value: "oklch(0.72 0.14 85)" },
  { label: "Rose", value: "oklch(0.58 0.18 15)" },
];

const emptyForm = {
  name: "",
  description: "",
  color: COLOR_PRESETS[0].value,
};

export function CustomCreateProjectSheet({
  workspaceId,
  onCreated,
}: {
  workspaceId: string;
  onCreated?: (projectId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

  function reset() {
    setForm(emptyForm);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Project name is required");
      return;
    }
    setSaving(true);
    try {
      const { project } = await api.customProductivity.createProject(workspaceId, {
        name: form.name.trim(),
        description: form.description.trim(),
        color: form.color,
      });
      toast.success(`Project "${project.name}" created`);
      void queryClient.invalidateQueries({ queryKey: ["custom-projects", workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ["custom-productivity-hub", workspaceId] });
      setOpen(false);
      reset();
      onCreated?.(project.id);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not create project");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <SheetTrigger asChild>
        <Button
          size="sm"
          style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
        >
          <Plus className="mr-2 h-4 w-4" /> New project
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>New project</SheetTitle>
          <SheetDescription>
            Add a project with description and color. Kanban columns (To Do, In Progress, Review,
            Done) are created automatically.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="cp-name">Project name *</Label>
            <Input
              id="cp-name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Website redesign"
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cp-desc">Description</Label>
            <Textarea
              id="cp-desc"
              rows={4}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Goals, scope, stakeholders, or delivery notes…"
            />
          </div>
          <div className="space-y-2">
            <Label>Accent color</Label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  className={cn(
                    "h-9 w-9 rounded-lg border-2 transition-transform hover:scale-105",
                    form.color === c.value
                      ? "border-foreground ring-2 ring-offset-2 ring-[var(--sector-primary)]"
                      : "border-transparent",
                  )}
                  style={{ background: c.value }}
                  onClick={() => setForm((f) => ({ ...f, color: c.value }))}
                />
              ))}
            </div>
          </div>
          <p className="text-xs text-muted-foreground rounded-md bg-muted/50 px-3 py-2">
            After creation, open the project card to manage tasks on the Kanban board.
          </p>
          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={saving || !form.name.trim()}>
              {saving ? "Creating…" : "Create project"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
