import { useRef, useState } from "react";
import { FileText, Upload } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { api, ApiClientError, resolveUploadUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import { toast } from "sonner";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { customSectorWriteAllowed } from "@/modules/custom/customWriteAccess";

function formatBytes(bytes?: number) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function CustomDocuments({
  workspaceId,
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const { hub, isOffline } = useCustomProductivity(workspaceId);
  const canUpload = customSectorWriteAllowed(workspaceContext, previewRole, "docsWrite");
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const docsQuery = useQuery({
    queryKey: ["custom-documents", workspaceId],
    queryFn: () => api.customProductivity.listDocuments(workspaceId!),
    enabled: Boolean(workspaceId && !isOffline),
    retry: false,
  });

  const documents = isOffline ? hub.documents : (docsQuery.data?.documents ?? hub.documents);

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !workspaceId) return;

    setUploading(true);
    try {
      await api.customProductivity.uploadDocument(workspaceId, file);
      toast.success(`Uploaded "${file.name}"`);
      await queryClient.invalidateQueries({ queryKey: ["custom-documents", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["custom-hub", workspaceId] });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Files & documents</h1>
          <p className="text-sm text-muted-foreground">
            Upload, organize folders, preview, and share
          </p>
        </div>
        {!isOffline && workspaceId && canUpload ? (
          <>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.doc,.docx,.md,.txt,.markdown,.json,.yaml,.yml,.csv,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.gif,.webp,.zip"
              onChange={handleFileSelected}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="mr-2 h-4 w-4" />
              {uploading ? "Uploading…" : "Upload"}
            </Button>
          </>
        ) : null}
      </div>

      <Panel title="Library" subtitle={`${documents.length} files`}>
        {documents.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No files yet.</p>
        ) : (
          <ul className="space-y-2">
            {documents.map((d) => (
              <li
                key={d.id}
                className="flex items-center gap-3 rounded-lg border border-border/60 px-3 py-2 transition-colors hover:bg-muted/30"
              >
                <FileText className="h-5 w-5 shrink-0 text-[var(--sector-primary)]" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{d.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.kind ?? "File"}
                    {d.sizeBytes ? ` · ${formatBytes(d.sizeBytes)}` : ""}
                    {d.createdAt ? ` · ${format(new Date(d.createdAt), "MMM d")}` : ""}
                  </p>
                </div>
                {d.url ? (
                  <a
                    href={resolveUploadUrl(d.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 text-xs font-medium text-primary hover:underline"
                  >
                    Open
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
