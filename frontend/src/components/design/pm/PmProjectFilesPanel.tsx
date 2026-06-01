import { useRef, useState } from "react";
import { format } from "date-fns";
import { useMutation } from "@tanstack/react-query";
import { api, resolveUploadUrl, type DesignPmProjectFile } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";

export function PmProjectFilesPanel({
  workspaceId,
  projectId,
  files,
  onRefresh,
}: {
  workspaceId: string;
  projectId: string;
  files: DesignPmProjectFile[];
  onRefresh: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [commentFileId, setCommentFileId] = useState<string | null>(null);
  const [commentBody, setCommentBody] = useState("");

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      api.designPm.uploadProjectFile(workspaceId, projectId, file, {
        title: file.name,
      }),
    onSuccess: () => {
      toast.success("File uploaded");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message || "Upload failed"),
  });

  const commentMutation = useMutation({
    mutationFn: () =>
      api.designPm.postProjectFileComment(workspaceId, projectId, {
        uploadId: commentFileId,
        body: commentBody,
      }),
    onSuccess: () => {
      setCommentBody("");
      setCommentFileId(null);
      toast.success("Comment saved");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message || "Could not comment"),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) uploadMutation.mutate(f);
            e.target.value = "";
          }}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={uploadMutation.isPending}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="mr-2 h-4 w-4" />
          {uploadMutation.isPending ? "Uploading…" : "Upload file"}
        </Button>
      </div>

      {files.length === 0 ? (
        <p className="text-sm text-muted-foreground">No files uploaded for this project yet.</p>
      ) : (
        <ul className="space-y-2">
          {files.map((f) => {
            const url = resolveUploadUrl(f.fileUrl);
            return (
              <li key={`${f.kind}-${f.id}`} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-sm">{f.title || f.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {f.uploadedByName ?? "Member"}
                      {f.createdAt ? ` · ${format(new Date(f.createdAt), "PPp")}` : ""}
                      {f.commentCount ? ` · ${f.commentCount} comment(s)` : ""}
                    </p>
                  </div>
                  <Badge variant="outline" className="capitalize">
                    {f.approvalStatus ?? f.status ?? "draft"}
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {url ? (
                    <>
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-[var(--sector-primary)] underline"
                      >
                        Preview
                      </a>
                      <a
                        href={url}
                        download={f.fileName}
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <Download className="h-3 w-3" />
                        Download
                      </a>
                    </>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setCommentFileId(f.kind === "upload" ? f.id : null)}
                  >
                    Comment
                  </Button>
                </div>
                {(f.versions?.length ?? 0) > 1 ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Version {f.currentVersion ?? 1} · {f.versions?.length} revisions
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {commentFileId ? (
        <div className="rounded-lg border border-dashed p-3 space-y-2">
          <p className="text-xs font-medium">Comment on file</p>
          <Textarea
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            rows={2}
            placeholder="Feedback on this asset…"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={!commentBody.trim() || commentMutation.isPending}
              onClick={() => commentMutation.mutate()}
            >
              Save comment
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCommentFileId(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
