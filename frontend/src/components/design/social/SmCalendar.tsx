import { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ApiClientError, api, type ContentPromotion, type DesignContentPost } from "@/lib/api";
import { useSocialMediaHub } from "@/modules/design/useSocialMediaHub";
import {
  WORKFLOW_STATUS_META,
  resolveWorkflowStatus,
} from "@/modules/design/social/socialConstants";
import { PostEditorSheet, formToPayload, postToForm, type PostFormState } from "./PostEditorSheet";
import { cn } from "@/lib/utils";

function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}

function resolvePostId(post?: DesignContentPost | null): string | undefined {
  const id = post?.id;
  if (!id || id === "undefined") return undefined;
  return id;
}

function promotionToFields(promo?: ContentPromotion | null) {
  if (!promo) return { budget: "", ads: "", influencer: "" };
  const adsFromBreakdown = promo.breakdown?.find((b) => b.category === "ads")?.amount;
  const influencerFromBreakdown = promo.breakdown?.find((b) => b.category === "influencer")?.amount;
  return {
    budget: promo.allocatedBudget != null ? String(promo.allocatedBudget) : "",
    ads: String(adsFromBreakdown ?? promo.adSpend ?? ""),
    influencer: String(influencerFromBreakdown ?? promo.collaborationCost ?? ""),
  };
}

type CalView = "month" | "week" | "day";

export function SmCalendar({ workspaceId }: { workspaceId?: string }) {
  const { hub, isOffline, apiError, refresh } = useSocialMediaHub(workspaceId);
  const [view, setView] = useState<CalView>("month");
  const [cursor, setCursor] = useState(new Date());
  const [filterPlatform, setFilterPlatform] = useState("");
  const [filterCampaign, setFilterCampaign] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<DesignContentPost | null>(null);
  const [createDate, setCreateDate] = useState<Date | null>(null);
  const [form, setForm] = useState<PostFormState>(postToForm());
  const [saving, setSaving] = useState(false);
  const [promoBudget, setPromoBudget] = useState("");
  const [promoAds, setPromoAds] = useState("");
  const [promoInfluencer, setPromoInfluencer] = useState("");

  const filtered = useMemo(() => {
    return hub.posts.filter((p) => {
      if (filterPlatform && p.platform !== filterPlatform) return false;
      if (filterCampaign && p.campaignId !== filterCampaign) return false;
      if (filterStatus && resolveWorkflowStatus(p) !== filterStatus) return false;
      return true;
    });
  }, [hub.posts, filterPlatform, filterCampaign, filterStatus]);

  const days = useMemo(() => {
    if (view === "day") return [cursor];
    if (view === "week") {
      const start = startOfWeek(cursor, { weekStartsOn: 1 });
      return eachDayOfInterval({ start, end: addDays(start, 6) });
    }
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [view, cursor]);

  function postsOnDay(day: Date) {
    return filtered.filter((p) => isSameDay(new Date(p.scheduledAt), day));
  }

  function openCreate(day: Date) {
    setEditing(null);
    setCreateDate(day);
    setForm(postToForm(null, day));
    setPromoBudget("");
    setPromoAds("");
    setPromoInfluencer("");
    setEditorOpen(true);
  }

  function openEdit(post: DesignContentPost) {
    setEditing(post);
    setCreateDate(null);
    setForm(postToForm(post));
    const promo = hub.budget?.promotions?.find((p) => p.postId === post.id);
    const fields = promotionToFields(promo);
    setPromoBudget(fields.budget);
    setPromoAds(fields.ads);
    setPromoInfluencer(fields.influencer);
    setEditorOpen(true);
  }

  async function savePost() {
    if (!workspaceId) {
      toast.error("No workspace selected.");
      return;
    }
    if (isOffline) {
      toast.error(
        apiErrorMessage(apiError) ||
          "Cannot reach the social media API. Check that the backend is running.",
      );
      return;
    }
    if (!form.title.trim()) {
      toast.error("Title is required.");
      return;
    }
    setSaving(true);
    try {
      const body = formToPayload(form);
      let postId = editing?.id;
      if (editing) {
        const res = await api.socialManager.updatePost(workspaceId, editing.id, body);
        postId = resolvePostId(res.post) ?? editing.id;
      } else {
        const res = await api.socialManager.createPost(workspaceId, body);
        postId = resolvePostId(res.post);
      }
      if (!postId) {
        throw new Error("Post was saved but the server did not return a valid id.");
      }
      const hasPromo =
        Boolean(promoBudget.trim()) || Boolean(promoAds.trim()) || Boolean(promoInfluencer.trim());
      if (hasPromo) {
        await api.socialManager.savePostPromotion(workspaceId, postId, {
          campaignId: form.campaignId || undefined,
          allocatedBudget: Number(promoBudget) || 0,
          adSpend: Number(promoAds) || 0,
          collaborationCost: Number(promoInfluencer) || 0,
          breakdown: [
            ...(Number(promoAds) ? [{ category: "ads", amount: Number(promoAds) }] : []),
            ...(Number(promoInfluencer)
              ? [{ category: "influencer", amount: Number(promoInfluencer) }]
              : []),
          ],
          spendingStatus: "scheduled",
        });
      }
      setEditorOpen(false);
      toast.success(editing ? "Content updated." : "Content scheduled.");
      void refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function onDropDay(day: Date) {
    if (!dragId || !workspaceId || isOffline) return;
    const post = hub.posts.find((p) => p.id === dragId);
    if (!post) return;
    const prev = new Date(post.scheduledAt);
    const next = new Date(day);
    next.setHours(prev.getHours(), prev.getMinutes(), 0, 0);
    await api.socialManager.updatePost(workspaceId, dragId, { scheduledAt: next.toISOString() });
    setDragId(null);
    void refresh();
  }

  function nav(delta: number) {
    if (view === "month") setCursor((c) => (delta < 0 ? subMonths(c, 1) : addMonths(c, 1)));
    else if (view === "week") setCursor((c) => (delta < 0 ? subWeeks(c, 1) : addWeeks(c, 1)));
    else setCursor((c) => addDays(c, delta));
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {isOffline ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
          Cannot load calendar data — {apiErrorMessage(apiError)}. Start MongoDB and the backend,
          then refresh.
        </div>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Content calendar</h1>
          <p className="text-sm text-muted-foreground">
            Create, drag, and manage your publishing workflow
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["month", "week", "day"] as const).map((v) => (
            <Button
              key={v}
              size="sm"
              variant={view === v ? "default" : "outline"}
              className={cn(
                view === v && "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]",
              )}
              onClick={() => setView(v)}
            >
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <select
          className="h-9 rounded-md border border-input px-2 text-sm"
          value={filterPlatform}
          onChange={(e) => setFilterPlatform(e.target.value)}
        >
          <option value="">All platforms</option>
          {[...new Set(hub.posts.map((p) => p.platform).filter(Boolean))].map((pl) => (
            <option key={pl} value={pl}>
              {pl}
            </option>
          ))}
        </select>
        <select
          className="h-9 rounded-md border border-input px-2 text-sm"
          value={filterCampaign}
          onChange={(e) => setFilterCampaign(e.target.value)}
        >
          <option value="">All campaigns</option>
          {hub.campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="h-9 rounded-md border border-input px-2 text-sm"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {Object.keys(WORKFLOW_STATUS_META).map((s) => (
            <option key={s} value={s}>
              {WORKFLOW_STATUS_META[s as keyof typeof WORKFLOW_STATUS_META].label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-2">
        <Button variant="ghost" size="icon" onClick={() => nav(-1)}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="font-semibold">
          {format(cursor, view === "day" ? "EEEE, MMMM d, yyyy" : "MMMM yyyy")}
        </span>
        <Button variant="ghost" size="icon" onClick={() => nav(1)}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div
        className={cn(
          "grid gap-1",
          view === "month" ? "grid-cols-7" : view === "week" ? "grid-cols-7" : "grid-cols-1",
        )}
      >
        {view !== "day" &&
          ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div key={d} className="py-1 text-center text-xs font-medium text-muted-foreground">
              {d}
            </div>
          ))}
        {days.map((day) => {
          const items = postsOnDay(day);
          const inMonth = day.getMonth() === cursor.getMonth();
          return (
            <div
              key={day.toISOString()}
              className={cn(
                "min-h-[100px] rounded-lg border border-border/80 bg-card/50 p-1 transition-colors",
                view === "month" && !inMonth && "opacity-40",
                "hover:border-[var(--sector-primary)]/30",
              )}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => void onDropDay(day)}
            >
              <button
                type="button"
                className="flex w-full items-center justify-between px-1 py-0.5 text-xs font-medium hover:text-[var(--sector-primary)]"
                onClick={() => openCreate(day)}
              >
                <span>{format(day, "d")}</span>
                <Plus className="h-3 w-3 opacity-60" />
              </button>
              <div className="space-y-0.5">
                {items.map((p) => {
                  const ws = resolveWorkflowStatus(p);
                  const meta = WORKFLOW_STATUS_META[ws];
                  return (
                    <button
                      key={p.id}
                      type="button"
                      draggable={!isOffline}
                      onDragStart={() => setDragId(p.id)}
                      onClick={() => openEdit(p)}
                      className={cn(
                        "w-full truncate rounded px-1 py-0.5 text-left text-[10px] border",
                        meta.bg,
                      )}
                    >
                      {format(new Date(p.scheduledAt), "HH:mm")} {p.title}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <PostEditorSheet
        open={editorOpen}
        onOpenChange={setEditorOpen}
        title={editing ? "Edit scheduled content" : "Create scheduled content"}
        subtitle={createDate ? format(createDate, "EEEE, MMM d") : undefined}
        form={form}
        setForm={setForm}
        campaigns={hub.campaigns}
        designers={hub.designers}
        saving={saving}
        onSubmit={() => void savePost()}
        onDelete={
          editing && workspaceId && !isOffline
            ? () =>
                void api.socialManager.deletePost(workspaceId, editing.id).then(() => {
                  setEditorOpen(false);
                  void refresh();
                })
            : undefined
        }
        promotionFields={
          <div className="space-y-3 rounded-lg border border-dashed border-border p-3">
            <p className="text-xs font-medium uppercase text-muted-foreground">
              Content-level budget
            </p>
            <div>
              <label className="text-sm font-medium">Total post budget ($)</label>
              <input
                type="number"
                className="mt-1 flex h-10 w-full rounded-md border border-input px-3 text-sm"
                value={promoBudget}
                onChange={(e) => setPromoBudget(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-sm font-medium">Ads ($)</label>
                <input
                  type="number"
                  className="mt-1 flex h-10 w-full rounded-md border border-input px-3 text-sm"
                  value={promoAds}
                  onChange={(e) => setPromoAds(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Influencer ($)</label>
                <input
                  type="number"
                  className="mt-1 flex h-10 w-full rounded-md border border-input px-3 text-sm"
                  value={promoInfluencer}
                  onChange={(e) => setPromoInfluencer(e.target.value)}
                />
              </div>
            </div>
          </div>
        }
      />
    </div>
  );
}
