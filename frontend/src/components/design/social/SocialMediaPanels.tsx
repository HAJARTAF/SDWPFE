import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { ApiClientError, api } from "@/lib/api";
import { useSocialMediaHub } from "@/modules/design/useSocialMediaHub";
import {
  WORKFLOW_STATUS_META,
  resolveWorkflowStatus,
  PLATFORMS,
} from "@/modules/design/social/socialConstants";
import { PostEditorSheet, formToPayload, postToForm } from "./PostEditorSheet";
import { cn } from "@/lib/utils";

function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}

function inferAssetKind(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase();
  const map: Record<string, string> = {
    svg: "SVG",
    psd: "PSD",
    png: "PNG",
    jpg: "JPG",
    jpeg: "JPG",
    gif: "GIF",
    webp: "WEBP",
    mp4: "MP4",
    mov: "MOV",
    pdf: "PDF",
    ai: "AI",
  };
  return map[ext ?? ""] ?? "File";
}

function assetPreviewLabel(name: string, kind?: string): string {
  const fromName = inferAssetKind(name);
  if (fromName !== "File") return fromName;
  return (kind ?? "file").toUpperCase();
}

function useSm(workspaceId?: string) {
  return useSocialMediaHub(workspaceId);
}

export function SmScheduledPosts({ workspaceId }: { workspaceId?: string }) {
  const { hub, isOffline, refresh } = useSm(workspaceId);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(postToForm());
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const sorted = useMemo(
    () =>
      [...hub.posts].sort(
        (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
      ),
    [hub.posts],
  );

  async function save() {
    if (!workspaceId || isOffline) return;
    setSaving(true);
    try {
      const body = formToPayload(form);
      if (editing) await api.socialManager.updatePost(workspaceId, editing, body);
      else await api.socialManager.createPost(workspaceId, body);
      setOpen(false);
      void refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Scheduled posts</h1>
        <p className="text-sm text-muted-foreground">
          Publishing queue — edit, duplicate, or reschedule
        </p>
      </div>
      <div className="space-y-3">
        {sorted.map((p) => {
          const ws = resolveWorkflowStatus(p);
          const meta = WORKFLOW_STATUS_META[ws];
          const designer = hub.designers.find((d) => d.userId === p.assignedDesignerId);
          return (
            <div
              key={p.id}
              className="rounded-xl border border-border bg-card p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{p.title}</h3>
                  <p className="text-sm text-muted-foreground line-clamp-2">{p.caption}</p>
                </div>
                <Badge className={cn("capitalize border", meta.bg, meta.color)}>{meta.label}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                <Badge variant="outline">{p.platform}</Badge>
                <span>{format(new Date(p.scheduledAt), "EEE, MMM d · h:mm a")}</span>
                {designer ? <span>Designer: {designer.name}</span> : null}
              </div>
              {!isOffline && workspaceId && (
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditing(p.id);
                      setForm(postToForm(p));
                      setOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void api.socialManager.duplicatePost(workspaceId, p.id).then(() => refresh())
                    }
                  >
                    <Copy className="mr-1 h-3 w-3" /> Duplicate
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() =>
                      void api.socialManager.deletePost(workspaceId, p.id).then(() => refresh())
                    }
                  >
                    <Trash2 className="mr-1 h-3 w-3" /> Cancel
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <PostEditorSheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Edit post" : "Schedule post"}
        form={form}
        setForm={setForm}
        campaigns={hub.campaigns}
        designers={hub.designers}
        saving={saving}
        onSubmit={() => void save()}
      />
    </div>
  );
}

export function SmCampaigns({ workspaceId }: { workspaceId?: string }) {
  const { hub } = useSm(workspaceId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Campaigns</h1>
        <p className="text-sm text-muted-foreground">
          Campaigns are created by Marketing. You execute content and operational spend within your
          allocated budget.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {hub.campaigns.map((c) => {
          const linked = hub.posts.filter((p) => p.campaignId === c.id);
          const total = c.totalBudget ?? c.budget ?? 0;
          const sm = c.socialMediaAllocated ?? 0;
          const smSpent = c.socialMediaSpent ?? 0;
          const smPct = sm ? Math.min(100, Math.round((smSpent / sm) * 100)) : 0;
          return (
            <div
              key={c.id}
              className="rounded-2xl border border-border bg-card p-6 hover:shadow-lg"
            >
              <h2 className="text-xl font-semibold">{c.name}</h2>
              <Badge className="mt-2 capitalize" variant="secondary">
                {c.status}
              </Badge>
              {c.goal ? <p className="mt-3 text-sm text-muted-foreground">{c.goal}</p> : null}
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs text-muted-foreground">Total budget (Marketing)</p>
                  <p className="font-semibold">${total.toLocaleString()}</p>
                </div>
                <div className="rounded-lg bg-[var(--sector-glow)]/50 p-3 border border-[var(--sector-primary)]/20">
                  <p className="text-xs text-muted-foreground">Your operational budget</p>
                  <p className="font-semibold text-[var(--sector-primary)]">
                    ${sm.toLocaleString()}
                  </p>
                  <div className="mt-2 h-1.5 rounded-full bg-border">
                    <div
                      className="h-1.5 rounded-full bg-[var(--sector-primary)]"
                      style={{ width: `${smPct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    ${smSpent.toLocaleString()} spent
                  </p>
                </div>
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs text-muted-foreground">ROI</p>
                  <p className="font-semibold">{c.roi ?? "—"}x</p>
                </div>
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs text-muted-foreground">Linked content</p>
                  <p className="font-semibold">{linked.length} posts</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SmCreativeRequests({ workspaceId }: { workspaceId?: string }) {
  const { hub, isOffline, refresh } = useSm(workspaceId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dimensions, setDimensions] = useState("");
  const [platform, setPlatform] = useState("Instagram");
  const [designerId, setDesignerId] = useState("");
  const [deadline, setDeadline] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId || isOffline || !title.trim()) return;
    await api.socialManager.createCreativeRequest(workspaceId, {
      title,
      description,
      dimensions,
      platform,
      assignedDesignerId: designerId || undefined,
      deadline: deadline ? new Date(`${deadline}T17:00:00`).toISOString() : undefined,
      priority: "high",
    });
    setTitle("");
    setDescription("");
    void refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Creative requests</h1>
        <p className="text-sm text-muted-foreground">
          Request designs from graphic designers — synced to their task board
        </p>
      </div>
      {!isOffline && (
        <Panel title="New creative request">
          <form onSubmit={(e) => void submit(e)} className="grid gap-3 sm:grid-cols-2">
            <Input
              className="sm:col-span-2"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <textarea
              className="sm:col-span-2 min-h-[80px] rounded-md border border-input px-3 py-2 text-sm"
              placeholder="Description & content needs"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <Input
              placeholder="Dimensions (e.g. 1080x1920)"
              value={dimensions}
              onChange={(e) => setDimensions(e.target.value)}
            />
            <select
              className="h-10 rounded-md border border-input px-2 text-sm"
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
            >
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            <select
              className="h-10 rounded-md border border-input px-2 text-sm"
              value={designerId}
              onChange={(e) => setDesignerId(e.target.value)}
            >
              <option value="">Assign designer</option>
              {hub.designers.map((d) => (
                <option key={d.userId} value={d.userId}>
                  {d.name}
                </option>
              ))}
            </select>
            <Button type="submit" className="sm:col-span-2">
              Send to design team
            </Button>
          </form>
        </Panel>
      )}
      <div className="space-y-3">
        {hub.creativeRequests.map((r) => (
          <div key={r.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex justify-between gap-2">
              <h3 className="font-semibold">{r.title}</h3>
              <Badge variant="secondary" className="capitalize">
                {r.status}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {r.platform} · {r.dimensions || "—"} ·{" "}
              {r.deadline ? format(new Date(r.deadline), "MMM d") : "No deadline"}
            </p>
            {r.designTaskId ? (
              <p className="mt-1 text-xs text-[var(--sector-primary)]">
                ✓ Synced to designer kanban
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SmAssets({ workspaceId }: { workspaceId?: string }) {
  const { hub, isOffline, apiError, refresh } = useSm(workspaceId);
  const [filter, setFilter] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState("auto");
  const [saving, setSaving] = useState(false);

  const filteredAssets = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return hub.assets;
    return hub.assets.filter((a) => a.name.toLowerCase().includes(q));
  }, [hub.assets, filter]);

  function openAdd() {
    if (isOffline) {
      toast.error(
        apiErrorMessage(apiError) || "Cannot reach the API. Start the backend and refresh.",
      );
      return;
    }
    setNewName("");
    setNewKind("auto");
    setAddOpen(true);
  }

  async function submitAdd(e?: React.FormEvent) {
    e?.preventDefault();
    if (!workspaceId) {
      toast.error("No workspace selected.");
      return;
    }
    if (isOffline) {
      toast.error(apiErrorMessage(apiError) || "Cannot reach the API.");
      return;
    }
    const name = newName.trim();
    if (!name) {
      toast.error("Enter a file name (e.g. logo-primary.svg).");
      return;
    }
    const kind = newKind === "auto" ? inferAssetKind(name) : newKind;
    setSaving(true);
    try {
      await api.designAgency.createAsset(workspaceId, {
        name,
        kind,
        category: "social_media",
      });
      setAddOpen(false);
      setNewName("");
      toast.success("Asset added to your library.");
      void refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Media & assets</h1>
        <p className="text-sm text-muted-foreground">Brand library — images, videos, templates</p>
      </div>

      {isOffline ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
          Cannot load assets — {apiErrorMessage(apiError)}. Start MongoDB and the backend, then
          refresh.
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Search assets…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="max-w-md flex-1"
        />
        <Button
          onClick={openAdd}
          disabled={!workspaceId || isOffline}
          style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add asset
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filteredAssets.map((a) => (
          <div key={a.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex h-24 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground text-xs font-medium">
              {assetPreviewLabel(a.name, a.kind)}
            </div>
            <p className="mt-2 font-medium truncate">{a.name}</p>
            <p className="text-xs text-muted-foreground">v{a.version ?? 1}</p>
          </div>
        ))}
        {!filteredAssets.length && (
          <p className="col-span-full py-12 text-center text-sm text-muted-foreground">
            {filter.trim()
              ? "No assets match your search."
              : "No assets yet. Click Add asset to upload to the library."}
          </p>
        )}
      </div>

      <Sheet open={addOpen} onOpenChange={setAddOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Add asset</SheetTitle>
            <SheetDescription>
              Add a file to your brand library. Use a name with an extension (e.g. .svg, .psd).
            </SheetDescription>
          </SheetHeader>
          <form className="mt-6 space-y-4" onSubmit={(e) => void submitAdd(e)}>
            <div>
              <label className="text-sm font-medium">File name *</label>
              <Input
                className="mt-1"
                placeholder="logo-primary.svg"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div>
              <label className="text-sm font-medium">Type</label>
              <select
                className="mt-1 flex h-10 w-full rounded-md border border-input px-2 text-sm"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value)}
              >
                <option value="auto">Detect from extension</option>
                <option value="SVG">SVG</option>
                <option value="PSD">PSD</option>
                <option value="PNG">PNG</option>
                <option value="JPG">JPG</option>
                <option value="MP4">Video (MP4)</option>
                <option value="PDF">PDF</option>
                <option value="File">Other</option>
              </select>
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? "Adding…" : "Add to library"}
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function SmAnalytics({ workspaceId }: { workspaceId?: string }) {
  const { hub } = useSm(workspaceId);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Analytics</h1>
        <p className="text-sm text-muted-foreground">
          Engagement, campaign comparison, posting frequency
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <AnalyticsChart
            title="Engagement"
            subtitle="Last 7 days"
            data={hub.analytics.engagementSeries}
            primaryLabel="Engagement"
          />
        </Panel>
        <Panel title="By platform">
          <ul className="space-y-2">
            {hub.analytics.platformBreakdown.map((p) => (
              <li key={p.platform} className="flex justify-between text-sm">
                <span>{p.platform}</span>
                <strong>{p.count}</strong>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel title="Campaign performance">
        <div className="grid gap-3 sm:grid-cols-3">
          {hub.analytics.campaignPerformance.map((c) => (
            <div key={c.id} className="rounded-lg bg-muted/40 p-3">
              <p className="font-medium">{c.name}</p>
              <p className="text-xs text-muted-foreground">
                Reach {(c.reach ?? 0).toLocaleString()} · ROI {c.roi}x
              </p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

export function SmNotifications({ workspaceId }: { workspaceId?: string }) {
  const { hub, isOffline, refresh } = useSm(workspaceId);

  async function markAllRead() {
    if (!workspaceId || isOffline) return;
    await api.socialManager.markNotificationsRead(workspaceId);
    void refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Approvals, deadlines, messages, and design updates
          </p>
        </div>
        {!isOffline && hub.notifications.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => void markAllRead()}>
            Mark all read
          </Button>
        )}
      </div>
      <div className="space-y-2">
        {hub.notifications.map((n) => (
          <div
            key={n.id}
            className={cn(
              "rounded-xl border border-border bg-card px-4 py-3",
              !n.readAt && "border-[var(--sector-primary)]/30",
            )}
          >
            <p className="font-medium">{n.title}</p>
            {n.body ? <p className="text-sm text-muted-foreground">{n.body}</p> : null}
            <p className="mt-1 text-xs capitalize text-muted-foreground">
              {n.type.replace(/_/g, " ")}
            </p>
          </div>
        ))}
        {!hub.notifications.length && (
          <p className="text-center text-muted-foreground py-12">No notifications</p>
        )}
      </div>
    </div>
  );
}
