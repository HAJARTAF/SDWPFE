import { useState, useRef, useEffect } from "react";
import { useSearch } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { FileUp, Layers, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { api, type CreativeUpload, type GraphicDesignerHub } from "@/lib/api";
import { toast } from "sonner";

const ACCEPT_DEFAULT =
  "image/*,video/*,application/pdf,application/zip,.psd,.ai,.eps,.svg";

const STATUS_LABELS: Record<string, string> = {
  draft: "Brouillon",
  in_review: "En revue",
  submitted: "Soumis",
  approved: "Approuvé",
  rejected: "Refusé",
};

export function GdUploadCenter({
  hub,
  workspaceId,
  isOffline,
  onRefresh,
}: {
  hub: GraphicDesignerHub;
  workspaceId?: string;
  isOffline: boolean;
  onRefresh: () => void;
}) {
  const searchTaskId = useSearch({ from: "/dashboard/$sector", select: (s) => s.taskId });
  const fileRef = useRef<HTMLInputElement>(null);
  const versionRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("general");
  const [taskId, setTaskId] = useState("");

  useEffect(() => {
    if (searchTaskId && hub.tasks.some((t) => t.id === searchTaskId)) {
      setTaskId(searchTaskId);
    }
  }, [searchTaskId, hub.tasks]);
  const [versionTarget, setVersionTarget] = useState<CreativeUpload | null>(null);
  const [submitForReview, setSubmitForReview] = useState(false);

  const acceptAttr = hub.acceptedMimeTypes?.length
    ? hub.acceptedMimeTypes.join(",")
    : ACCEPT_DEFAULT;

  const upload = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.graphicDesigner.createUpload(workspaceId!, body),
    onSuccess: () => {
      toast.success("Fichier enregistré");
      setTitle("");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addVersion = useMutation({
    mutationFn: ({ uploadId, body }: { uploadId: string; body: Record<string, unknown> }) =>
      api.graphicDesigner.addUploadVersion(workspaceId!, uploadId, body),
    onSuccess: () => {
      toast.success("Nouvelle version ajoutée");
      setVersionTarget(null);
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleFile = (file: File, forUpload?: CreativeUpload) => {
    const payload = {
      title: title || file.name.replace(/\.[^.]+$/, ""),
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      fileSize: file.size,
      fileUrl: `/creative/${encodeURIComponent(file.name)}`,
      category,
      taskId: taskId || undefined,
      projectId:
        hub.tasks.find((t) => t.id === taskId)?.projectId ?? hub.projects[0]?.id,
      syncAsset: true,
      submit: submitForReview,
    };
    if (forUpload) {
      addVersion.mutate({
        uploadId: forUpload.id,
        body: {
          fileName: file.name,
          fileUrl: payload.fileUrl,
          mimeType: payload.mimeType,
          fileSize: file.size,
          label: `V${(forUpload.currentVersion ?? 1) + 1}`,
        },
      });
      return;
    }
    if (!title.trim()) setTitle(payload.title);
    upload.mutate(payload);
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="text-2xl font-semibold">Upload Center</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Images, vidéos, PSD, AI, PDF, ZIP — versioning, statut d&apos;approbation et historique.
        </p>
      </div>

      <div
        className="rounded-xl border-2 border-dashed border-[var(--sector-primary)]/30 bg-[var(--sector-primary)]/5 p-10 text-center transition-colors hover:border-[var(--sector-primary)]/50"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f && !isOffline) handleFile(f, versionTarget ?? undefined);
        }}
      >
        <FileUp className="h-10 w-10 mx-auto text-[var(--sector-primary)] opacity-80" />
        <p className="mt-3 font-medium">
          {versionTarget ? `Nouvelle version · ${versionTarget.title}` : "Glisser-déposer un fichier"}
        </p>
        <p className="text-xs text-muted-foreground mt-1">PNG, JPG, MP4, PDF, PSD, AI, SVG, ZIP</p>
        <input
          ref={fileRef}
          type="file"
          accept={acceptAttr}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f, versionTarget ?? undefined);
            e.target.value = "";
          }}
        />
        <input
          ref={versionRef}
          type="file"
          accept={acceptAttr}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && versionTarget) handleFile(f, versionTarget);
            e.target.value = "";
          }}
        />
        <Button
          className="mt-4"
          variant="secondary"
          disabled={isOffline}
          onClick={() => (versionTarget ? versionRef : fileRef).current?.click()}
        >
          Choisir un fichier
        </Button>
        {versionTarget && (
          <Button className="mt-2 ml-2" variant="ghost" size="sm" onClick={() => setVersionTarget(null)}>
            Annuler version
          </Button>
        )}
      </div>

      <Panel title="Détails" subtitle="Lier à une tâche et soumettre">
        <div className="grid gap-4 sm:grid-cols-2 max-w-2xl">
          <div>
            <Label>Titre</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nom du livrable" />
          </div>
          <div>
            <Label>Catégorie</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="branding">Branding</SelectItem>
                <SelectItem value="social_media">Social Media</SelectItem>
                <SelectItem value="advertisements">Ads</SelectItem>
                <SelectItem value="flyers">Flyers</SelectItem>
                <SelectItem value="campaign">Campaign</SelectItem>
                <SelectItem value="general">General</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label>Tâche liée</Label>
            <Select value={taskId || "_none"} onValueChange={(v) => setTaskId(v === "_none" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Aucune" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">Aucune</SelectItem>
                {hub.tasks.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="sm:col-span-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={submitForReview}
              onChange={(e) => setSubmitForReview(e.target.checked)}
            />
            Soumettre pour validation (notifie PM / marketing)
          </label>
        </div>
      </Panel>

      <Panel title="Bibliothèque" subtitle={`${hub.uploads.length} fichier(s)`}>
        <div className="space-y-3">
          {hub.uploads.map((u) => (
            <div key={u.id} className="rounded-lg border border-border p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{u.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {u.fileName} · {u.mimeType}
                    {u.uploadedByName ? ` · ${u.uploadedByName}` : ""}
                  </p>
                </div>
                <Badge variant="outline" className="capitalize border-0">
                  {STATUS_LABELS[u.status ?? "draft"] ?? u.status}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                {(u.versions ?? []).map((v) => (
                  <span
                    key={v.version}
                    className={`rounded px-2 py-0.5 ${
                      v.version === u.currentVersion ? "bg-[var(--sector-primary)]/20 font-medium" : "bg-muted"
                    }`}
                  >
                    {v.label}
                  </span>
                ))}
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs ml-auto"
                  disabled={isOffline}
                  onClick={() => setVersionTarget(u)}
                >
                  <Plus className="h-3 w-3 mr-1" /> Version
                </Button>
              </div>
            </div>
          ))}
          {!hub.uploads.length && (
            <p className="text-sm text-muted-foreground text-center py-6">Aucun upload pour le moment.</p>
          )}
        </div>
      </Panel>
    </div>
  );
}
