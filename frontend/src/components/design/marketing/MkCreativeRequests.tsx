import { useState } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Plus } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { useMarketingHub } from "@/modules/design/useMarketingHub";
function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
    </div>
  );
}

const PRIORITIES = ["low", "medium", "high", "urgent"] as const;

export function MkCreativeRequests({ workspaceId }: { workspaceId?: string }) {
  const { hub, refresh } = useMarketingHub(workspaceId);
  const [showForm, setShowForm] = useState(false);
  const [refs, setRefs] = useState("");
  const [form, setForm] = useState({
    title: "",
    description: "",
    dimensions: "1080×1080",
    platform: "Instagram",
    deadline: "",
    priority: "medium" as (typeof PRIORITIES)[number],
    campaignId: "",
    projectId: "",
  });

  async function submit() {
    if (!workspaceId || !form.title.trim()) return;
    await api.marketingManager.createCreativeRequest(workspaceId, {
      title: form.title,
      description: form.description,
      dimensions: form.dimensions,
      platform: form.platform,
      deadline: form.deadline ? new Date(form.deadline).toISOString() : undefined,
      priority: form.priority,
      campaignId: form.campaignId || undefined,
      projectId: form.projectId || undefined,
      references: refs
        .split("\n")
        .map((r) => r.trim())
        .filter(Boolean),
    });
    setShowForm(false);
    setRefs("");
    setForm({
      title: "",
      description: "",
      dimensions: "1080×1080",
      platform: "Instagram",
      deadline: "",
      priority: "medium",
      campaignId: "",
      projectId: "",
    });
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          title="Creative Requests"
          subtitle="Briefs pour l&apos;équipe design — notification automatique au designer et au PM"
        />
        <Button
          size="sm"
          onClick={() => setShowForm(true)}
          style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
        >
          <Plus className="mr-2 h-4 w-4" /> Nouvelle demande
        </Button>
      </div>

      {showForm && (
        <Panel title="Brief créatif">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              className="sm:col-span-2"
              placeholder="Titre de la demande"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <textarea
              className="sm:col-span-2 flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="Brief détaillé (objectif, ton, contraintes…)"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <Input
              placeholder="Dimensions (ex. 1080×1920)"
              value={form.dimensions}
              onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
            />
            <Input
              placeholder="Plateforme"
              value={form.platform}
              onChange={(e) => setForm({ ...form, platform: e.target.value })}
            />
            <Input
              type="datetime-local"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
            />
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={form.priority}
              onChange={(e) =>
                setForm({ ...form, priority: e.target.value as (typeof PRIORITIES)[number] })
              }
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm sm:col-span-2"
              value={form.campaignId}
              onChange={(e) => setForm({ ...form, campaignId: e.target.value })}
            >
              <option value="">Campagne liée</option>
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
              <option value="">Projet client</option>
              {(hub.projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <textarea
              className="sm:col-span-2 flex min-h-[64px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="Références (URLs, une par ligne)"
              value={refs}
              onChange={(e) => setRefs(e.target.value)}
            />
            <Button className="sm:col-span-2" onClick={() => void submit()}>
              Envoyer au design
            </Button>
          </div>
        </Panel>
      )}

      <div className="grid gap-4">
        {hub.creativeRequests.map((cr) => (
          <div key={cr.id} className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{cr.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground line-clamp-3">
                  {cr.description}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge
                  variant={cr.priority === "urgent" ? "destructive" : "secondary"}
                  className="capitalize"
                >
                  {cr.priority}
                </Badge>
                <Badge variant="outline" className="capitalize">
                  {cr.status}
                </Badge>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
              {cr.platform && <span>Plateforme : {cr.platform}</span>}
              {cr.dimensions && <span>Format : {cr.dimensions}</span>}
              {cr.deadline && (
                <span>
                  Deadline : {format(new Date(cr.deadline), "PP", { locale: fr })}
                </span>
              )}
            </div>
            {(cr.references?.length ?? 0) > 0 && (
              <ul className="mt-2 list-inside list-disc text-xs text-muted-foreground">
                {cr.references!.slice(0, 3).map((r, i) => (
                  <li key={i} className="truncate">
                    {r}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {!hub.creativeRequests.length && (
          <p className="text-sm text-muted-foreground">Aucune demande créative pour le moment.</p>
        )}
      </div>
    </div>
  );
}
