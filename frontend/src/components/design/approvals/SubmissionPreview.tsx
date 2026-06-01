import type { DesignApprovalItem } from "@/lib/api";
import { ExternalLink, FileImage } from "lucide-react";

export function SubmissionPreview({
  approval,
  subject,
}: {
  approval: DesignApprovalItem;
  subject?: Record<string, unknown> | null;
}) {
  const files = approval.files?.length
    ? approval.files
    : subject?.fileUrl
      ? [
          {
            name: String(subject.fileName ?? approval.title),
            url: String(subject.fileUrl),
            mimeType: String(subject.mimeType ?? ""),
          },
        ]
      : [];

  return (
    <div className="space-y-4">
      {files.length === 0 ? (
        <div className="flex h-48 items-center justify-center rounded-xl border border-dashed bg-muted/30">
          <FileImage className="h-10 w-10 text-muted-foreground opacity-50" />
        </div>
      ) : (
        <ul className="space-y-2">
          {files.map((f, i) => (
            <li key={i} className="rounded-lg border p-3">
              <p className="font-medium text-sm">{f.name || "File"}</p>
              {f.url ? (
                <a
                  href={f.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--sector-primary)] hover:underline"
                >
                  Open preview <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <p className="text-xs text-muted-foreground mt-1">No preview URL</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {approval.description ? (
        <p className="text-sm text-muted-foreground whitespace-pre-wrap">{approval.description}</p>
      ) : null}
    </div>
  );
}
