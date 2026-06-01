import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { api, ApiClientError, type DesignClient } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

const PROJECT_TYPES = [
  "branding",
  "social_media",
  "marketing_campaign",
  "uiux",
  "video",
  "web_design",
  "full_agency",
] as const;

type MilestoneDraft = { title: string; dueDate: string };

export function PmCreateProjectSheet({
  workspaceId,
  onCreated,
}: {
  workspaceId: string;
  onCreated: (projectId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([
    { title: "Kickoff", dueDate: "" },
    { title: "Client review", dueDate: "" },
    { title: "Final delivery", dueDate: "" },
  ]);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [selectedClientUsers, setSelectedClientUsers] = useState<string[]>([]);
  const [initialFiles, setInitialFiles] = useState<File[]>([]);

  const [form, setForm] = useState({
    projectName: "",
    description: "",
    objectives: "",
    projectType: "full_agency",
    priority: "medium",
    status: "planning",
    clientId: "",
    newClientName: "",
    startDate: "",
    dueDate: "",
    estimatedBudget: "",
    approvedBudget: "",
    currency: "USD",
    billingType: "fixed",
    tags: [] as string[],
  });

  const clientsQuery = useQuery({
    queryKey: ["pm-clients", workspaceId],
    queryFn: () => api.designPm.listClients(workspaceId),
    enabled: open,
  });

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: async () => {
      const res = await api.workspaces.listMembers(workspaceId);
      return {
        members: res.members.map((m) => ({
          userId: m.user.id,
          name: m.user.name,
          email: m.user.email,
          workspaceRole: m.workspaceRole,
        })),
      };
    },
    enabled: open,
  });

  const clients = clientsQuery.data?.clients ?? [];
  const members = membersQuery.data?.members ?? [];

  function addTag() {
    const t = tagInput.trim();
    if (!t || form.tags.includes(t)) return;
    setForm((f) => ({ ...f, tags: [...f.tags, t] }));
    setTagInput("");
  }

  function toggleMember(userId: string) {
    setSelectedMembers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  function toggleClientUser(userId: string) {
    setSelectedClientUsers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  const agencyMembers = members.filter((m) => m.workspaceRole !== "viewer");
  const clientPortalUsers = members.filter((m) => m.workspaceRole === "viewer");

  async function handleCreate() {
    if (!form.projectName.trim()) {
      toast.error("Project name is required");
      return;
    }
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        projectName: form.projectName.trim(),
        description: form.description,
        objectives: form.objectives,
        projectType: form.projectType,
        priority: form.priority,
        status: form.status,
        startDate: form.startDate || undefined,
        dueDate: form.dueDate || undefined,
        estimatedBudget: form.estimatedBudget ? Number(form.estimatedBudget) : 0,
        approvedBudget: form.approvedBudget ? Number(form.approvedBudget) : 0,
        currency: form.currency,
        billingType: form.billingType,
        tags: form.tags,
        memberIds: selectedMembers,
        clientContactIds: selectedClientUsers,
        milestones: milestones
          .filter((m) => m.title.trim())
          .map((m, i) => ({
            title: m.title.trim(),
            dueDate: m.dueDate || undefined,
            order: i,
          })),
      };
      if (form.newClientName.trim()) {
        body.newClient = { companyName: form.newClientName.trim() };
      } else if (form.clientId) {
        body.clientId = form.clientId;
      }

      const { project } = await api.designPm.createProject(workspaceId, body);

      for (const file of initialFiles) {
        try {
          await api.designPm.uploadProjectFile(workspaceId, project.id, file, {
            title: file.name,
            category: "brief",
          });
        } catch {
          toast.message(`Could not upload ${file.name}`);
        }
      }

      toast.success("Project created");
      setOpen(false);
      onCreated(project.id);
      setForm({
        projectName: "",
        description: "",
        objectives: "",
        projectType: "full_agency",
        priority: "medium",
        status: "planning",
        clientId: "",
        newClientName: "",
        startDate: "",
        dueDate: "",
        estimatedBudget: "",
        approvedBudget: "",
        currency: "USD",
        billingType: "fixed",
        tags: [],
      });
      setMilestones([
        { title: "Kickoff", dueDate: "" },
        { title: "Client review", dueDate: "" },
        { title: "Final delivery", dueDate: "" },
      ]);
      setSelectedMembers([]);
      setSelectedClientUsers([]);
      setInitialFiles([]);
    } catch (e) {
      let msg = e instanceof Error ? e.message : "Could not create project";
      if (e instanceof ApiClientError && e.details && typeof e.details === "object") {
        const parts = Object.values(e.details as Record<string, string>).filter(Boolean);
        if (parts.length) msg = parts.join(" · ");
      }
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}>
          <Plus className="mr-2 h-4 w-4" /> New project
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Create project</SheetTitle>
        </SheetHeader>
        <div className="mt-6 space-y-4 pb-8">
          <div>
            <Label>Project name *</Label>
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
          <div>
            <Label>Objectives</Label>
            <Textarea
              placeholder="Business goals, KPIs, deliverables expected…"
              value={form.objectives}
              onChange={(e) => setForm((f) => ({ ...f, objectives: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Type</Label>
              <Select
                value={form.projectType}
                onValueChange={(v) => setForm((f) => ({ ...f, projectType: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROJECT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t.replace(/_/g, " ")}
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Estimated budget</Label>
              <Input
                type="number"
                min={0}
                value={form.estimatedBudget}
                onChange={(e) => setForm((f) => ({ ...f, estimatedBudget: e.target.value }))}
              />
            </div>
            <div>
              <Label>Approved budget</Label>
              <Input
                type="number"
                min={0}
                value={form.approvedBudget}
                onChange={(e) => setForm((f) => ({ ...f, approvedBudget: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <Label>Client</Label>
            <Select
              value={form.clientId || "_none"}
              onValueChange={(v) =>
                setForm((f) => ({
                  ...f,
                  clientId: v === "_none" ? "" : v,
                  newClientName: "",
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Select client" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">None</SelectItem>
                {clients.map((c: DesignClient) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.companyName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Or new client</Label>
            <Input
              placeholder="Company name"
              value={form.newClientName}
              onChange={(e) =>
                setForm((f) => ({ ...f, newClientName: e.target.value, clientId: "" }))
              }
            />
          </div>
          <div>
            <Label>Client portal access</Label>
            <p className="text-xs text-muted-foreground mb-2">
              Invite workspace clients (viewer role). They receive portal access and a notification
              — no internal agency data.
            </p>
            {clientPortalUsers.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No client users in this workspace yet. Invite them as Client (viewer) from team
                settings.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {clientPortalUsers.map((m) => (
                  <button
                    key={m.userId}
                    type="button"
                    className={
                      selectedClientUsers.includes(m.userId)
                        ? "rounded-full bg-emerald-600 px-3 py-1 text-xs text-white"
                        : "rounded-full border px-3 py-1 text-xs text-muted-foreground hover:bg-muted"
                    }
                    onClick={() => toggleClientUser(m.userId)}
                  >
                    {m.name ?? m.email}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <Label>Agency team</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {agencyMembers.map((m) => (
                <button
                  key={m.userId}
                  type="button"
                  className={
                    selectedMembers.includes(m.userId)
                      ? "rounded-full bg-[var(--sector-primary)] px-3 py-1 text-xs text-[var(--sector-primary-fg)]"
                      : "rounded-full border px-3 py-1 text-xs text-muted-foreground hover:bg-muted"
                  }
                  onClick={() => toggleMember(m.userId)}
                >
                  {m.name ?? m.email}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label>Tags</Label>
            <div className="flex gap-2">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTag())}
              />
              <Button type="button" variant="outline" onClick={addTag}>
                Add
              </Button>
            </div>
            {form.tags.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {form.tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs"
                  >
                    {t}
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, tags: f.tags.filter((x) => x !== t) }))}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          <div>
            <Label>Milestones</Label>
            <ul className="mt-2 space-y-2">
              {milestones.map((m, i) => (
                <li key={i} className="grid grid-cols-[1fr_140px] gap-2">
                  <Input
                    placeholder="Milestone title"
                    value={m.title}
                    onChange={(e) => {
                      const next = [...milestones];
                      next[i] = { ...next[i], title: e.target.value };
                      setMilestones(next);
                    }}
                  />
                  <Input
                    type="date"
                    value={m.dueDate}
                    onChange={(e) => {
                      const next = [...milestones];
                      next[i] = { ...next[i], dueDate: e.target.value };
                      setMilestones(next);
                    }}
                  />
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => setMilestones((m) => [...m, { title: "", dueDate: "" }])}
            >
              + Add milestone
            </Button>
          </div>
          <div>
            <Label>Initial files</Label>
            <Input
              type="file"
              multiple
              className="mt-1"
              onChange={(e) => setInitialFiles(Array.from(e.target.files ?? []))}
            />
            {initialFiles.length > 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {initialFiles.length} file(s) will upload after project creation
              </p>
            ) : null}
          </div>
          <Button className="w-full" disabled={saving} onClick={() => void handleCreate()}>
            {saving ? "Creating…" : "Create project"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
