import { useMemo, useState } from "react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay } from "date-fns";
import { fr } from "date-fns/locale";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { useMarketingHub } from "@/modules/design/useMarketingHub";
import { cn } from "@/lib/utils";

function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
    </div>
  );
}

const CONTENT_TYPES = [
  { value: "instagram_post", label: "Post" },
  { value: "story", label: "Story" },
  { value: "reel", label: "Reel" },
  { value: "ad_campaign", label: "Ad" },
  { value: "carousel", label: "Carousel" },
  { value: "linkedin_post", label: "LinkedIn" },
  { value: "tiktok", label: "TikTok" },
];

type CalendarItem = {
  kind: string;
  id: string;
  title: string;
  platform?: string;
  contentType?: string;
  startAt: string;
  workflowStatus?: string;
  approvalStatus?: string;
  campaignName?: string;
  caption?: string;
};

export function MkContentCalendar({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh: refreshHub } = useMarketingHub(workspaceId);
  const qc = useQueryClient();
  const [cursor, setCursor] = useState(() => new Date());
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<CalendarItem | null>(null);
  const [form, setForm] = useState({
    title: "",
    caption: "",
    platform: "Instagram",
    contentType: "instagram_post",
    scheduledAt: "",
    campaignId: "",
    projectId: "",
  });

  const rangeFrom = startOfMonth(cursor).toISOString();
  const rangeTo = endOfMonth(cursor).toISOString();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["marketing-content-calendar", workspaceId, rangeFrom],
    enabled: Boolean(workspaceId),
    queryFn: () =>
      api.marketingManager.getContentCalendar(workspaceId!, {
        from: rangeFrom,
        to: rangeTo,
      }),
  });

  const items = (data?.items ?? []) as CalendarItem[];
  const days = useMemo(
    () => eachDayOfInterval({ start: startOfMonth(cursor), end: endOfMonth(cursor) }),
    [cursor],
  );

  async function schedulePost() {
    if (!workspaceId || !form.title.trim() || !form.scheduledAt) return;
    await api.marketingManager.createContentPost(workspaceId, {
      title: form.title,
      caption: form.caption,
      platform: form.platform,
      contentType: form.contentType,
      scheduledAt: new Date(form.scheduledAt).toISOString(),
      campaignId: form.campaignId || undefined,
      projectId: form.projectId || undefined,
      workflowStatus: "scheduled",
      approvalStatus: "pending",
    });
    setShowForm(false);
    setForm({
      title: "",
      caption: "",
      platform: "Instagram",
      contentType: "instagram_post",
      scheduledAt: "",
      campaignId: "",
      projectId: "",
    });
    await refetch();
    await refreshHub();
    void qc.invalidateQueries({ queryKey: ["marketing-hub", workspaceId] });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          title="Content Calendar"
          subtitle="Posts, stories, reels, ads — synchronisé avec campagnes, designers et PM"
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}>
            Mois préc.
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>
            Aujourd&apos;hui
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}>
            Mois suiv.
          </Button>
          <Button
            size="sm"
            onClick={() => setShowForm(true)}
            style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
          >
            <Plus className="mr-2 h-4 w-4" /> Programmer
          </Button>
        </div>
      </div>

      <p className="text-sm font-medium capitalize text-muted-foreground">
        {format(cursor, "MMMM yyyy", { locale: fr })}
        {isLoading ? " · chargement…" : ` · ${items.length} élément(s)`}
      </p>

      {showForm && (
        <Panel title="Nouvelle publication programmée">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              className="sm:col-span-2"
              placeholder="Titre"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <textarea
              className="sm:col-span-2 flex min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="Légende / copy"
              value={form.caption}
              onChange={(e) => setForm({ ...form, caption: e.target.value })}
            />
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={form.contentType}
              onChange={(e) => setForm({ ...form, contentType: e.target.value })}
            >
              {CONTENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <Input
              placeholder="Plateforme"
              value={form.platform}
              onChange={(e) => setForm({ ...form, platform: e.target.value })}
            />
            <Input
              type="datetime-local"
              className="sm:col-span-2"
              value={form.scheduledAt}
              onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
            />
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm sm:col-span-2"
              value={form.campaignId}
              onChange={(e) => setForm({ ...form, campaignId: e.target.value })}
            >
              <option value="">Campagne (optionnel)</option>
              {hub.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm sm:col-span-2"
              value={form.projectId}
              onChange={(e) => setForm({ ...form, projectId: e.target.value })}
            >
              <option value="">Projet lié (optionnel)</option>
              {(hub.projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.clientName ? ` · ${p.clientName}` : ""}
                </option>
              ))}
            </select>
            <Button className="sm:col-span-2" onClick={() => void schedulePost()}>
              Ajouter au calendrier
            </Button>
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
        {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: (days[0].getDay() + 6) % 7 }).map((_, i) => (
          <div key={`pad-${i}`} className="min-h-[88px] rounded-lg bg-muted/20" />
        ))}
        {days.map((day) => {
          const dayItems = items.filter((it) => isSameDay(new Date(it.startAt), day));
          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => dayItems[0] && setSelected(dayItems[0])}
              className={cn(
                "min-h-[88px] rounded-lg border border-border/60 bg-card p-1.5 text-left transition hover:border-[var(--sector-primary)]/40",
                isSameDay(day, new Date()) && "ring-1 ring-[var(--sector-primary)]/50",
              )}
            >
              <span className="text-xs font-semibold">{format(day, "d")}</span>
              <div className="mt-1 space-y-0.5">
                {dayItems.slice(0, 3).map((it) => (
                  <div
                    key={it.id}
                    className="truncate rounded bg-[var(--sector-primary)]/15 px-1 py-0.5 text-[10px] leading-tight"
                  >
                    {it.contentType?.replace(/_/g, " ") ?? "post"} · {it.title.slice(0, 14)}
                  </div>
                ))}
                {dayItems.length > 3 && (
                  <p className="text-[10px] text-muted-foreground">+{dayItems.length - 3}</p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <Panel title={selected.title}>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline" className="capitalize">
              {selected.contentType?.replace(/_/g, " ")}
            </Badge>
            <Badge variant="secondary">{selected.platform}</Badge>
            <Badge variant="outline" className="capitalize">
              {selected.workflowStatus}
            </Badge>
            <Badge
              variant={selected.approvalStatus === "approved" ? "default" : "secondary"}
              className="capitalize"
            >
              {selected.approvalStatus}
            </Badge>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {format(new Date(selected.startAt), "PPpp", { locale: fr })}
          </p>
          {selected.campaignName && (
            <p className="mt-2 text-sm">
              Campagne : <span className="font-medium">{selected.campaignName}</span>
            </p>
          )}
          {selected.caption && <p className="mt-2 text-sm">{selected.caption}</p>}
          <Button variant="ghost" size="sm" className="mt-4" onClick={() => setSelected(null)}>
            Fermer
          </Button>
        </Panel>
      )}
    </div>
  );
}
