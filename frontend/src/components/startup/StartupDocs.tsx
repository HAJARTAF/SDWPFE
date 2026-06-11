import { useCallback, useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { api, resolveUploadUrl, type StartupDocument } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { useStartupProject } from "@/modules/startup/StartupProjectContext";
import { StartupProjectMeta } from "./StartupProjectBar";

export function StartupDocs({ workspaceId, docType }: { workspaceId: string; docType?: string }) {
  const [documents, setDocuments] = useState<StartupDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resolvedDocType = docType ?? "technical";
  const { activeProjectId, projects } = useStartupProject();
  const [linkProjectId, setLinkProjectId] = useState("");

  const docProjectId = activeProjectId || linkProjectId || undefined;

  useEffect(() => {
    if (activeProjectId) setLinkProjectId(activeProjectId);
    else if (projects[0]?.id) setLinkProjectId((prev) => prev || projects[0].id);
  }, [activeProjectId, projects]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.startup.listDocuments(workspaceId, {
        docType,
        projectId: activeProjectId,
      });
      setDocuments(res.documents);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, docType, activeProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await api.startup.createDocument(workspaceId, {
      title: title.trim(),
      content,
      docType: resolvedDocType,
      projectId: docProjectId,
    });
    setTitle("");
    setContent("");
    load();
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    setUploadError(null);
    try {
      await api.startup.uploadDocument(workspaceId, file, {
        title: title.trim() || undefined,
        docType: resolvedDocType,
        content: content.trim() || undefined,
        projectId: docProjectId,
      });
      setTitle("");
      setContent("");
      await load();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Knowledge"
        title={docType === "product" ? "Product specs" : "Technical documentation"}
        description="API docs, technical notes, and specifications."
      />
      <form onSubmit={handleCreate} className="space-y-3 max-w-lg">
        {!activeProjectId && projects.length > 0 ? (
          <div className="space-y-1">
            <Label htmlFor="doc-project" className="text-xs text-muted-foreground">
              Link to project
            </Label>
            <select
              id="doc-project"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={linkProjectId}
              onChange={(e) => setLinkProjectId(e.target.value)}
            >
              <option value="">No project (workspace-wide)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Document title"
        />
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Content (markdown supported)"
          rows={6}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit">Save document</Button>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept=".pdf,.doc,.docx,.md,.txt,.markdown,.json,.yaml,.yml,.csv,.xlsx,.ppt,.pptx"
            onChange={handleFileSelected}
          />
          <Button
            type="button"
            variant="outline"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="mr-2 h-4 w-4" />
            {uploading ? "Uploading…" : "Upload document"}
          </Button>
        </div>
        {uploadError ? <p className="text-sm text-destructive">{uploadError}</p> : null}
        <p className="text-xs text-muted-foreground">
          Upload PDF, Word, Markdown, or other files. Optional title and notes apply to the upload.
        </p>
      </form>
      {documents.length === 0 ? (
        <StartupEmpty message="No documents yet." />
      ) : (
        <ul className="space-y-2">
          {documents.map((d) => (
            <Panel key={d.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-semibold">{d.title}</h3>
                {d.fileUrl ? (
                  <a
                    href={resolveUploadUrl(d.fileUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Download file
                  </a>
                ) : null}
              </div>
              <StartupProjectMeta projectId={d.projectId} className="mt-1" />
              <p className="text-xs text-muted-foreground">{d.docType}</p>
              {d.content ? (
                <pre className="mt-2 text-xs whitespace-pre-wrap line-clamp-6">{d.content}</pre>
              ) : null}
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
