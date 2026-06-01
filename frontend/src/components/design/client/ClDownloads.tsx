import { Download, ExternalLink } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import type { DesignClientHub } from "@/lib/api";

export function ClDownloads({ hub }: { hub: DesignClientHub }) {
  const projectName = (id?: string) =>
    hub.projects.find((p) => p.id === id)?.name ?? "Project";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Downloads</h1>
        <p className="text-sm text-muted-foreground">
          Approved deliverables, documents, and exports you are allowed to download.
        </p>
      </div>

      <Panel title="Available files">
        {hub.downloads.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Approved files will appear here once your agency publishes them.
          </p>
        ) : (
          <ul className="space-y-2">
            {hub.downloads.map((d) => (
              <li
                key={d.id}
                className="flex flex-col gap-2 rounded-lg border px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {projectName(d.projectId)} · {d.kind.replace(/_/g, " ")}
                    {d.version ? ` · v${d.version}` : ""}
                  </p>
                  {d.fileName && (
                    <p className="text-xs text-muted-foreground truncate max-w-md">{d.fileName}</p>
                  )}
                </div>
                {d.fileUrl && (
                  <Button size="sm" asChild>
                    <a href={d.fileUrl} download target="_blank" rel="noopener noreferrer">
                      <Download className="h-3.5 w-3.5 mr-1" /> Download
                    </a>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <p className="text-xs text-muted-foreground flex items-center gap-1">
        <ExternalLink className="h-3 w-3" />
        Links open in a new tab. Only validated assets are listed — internal drafts are never
        exposed.
      </p>
    </div>
  );
}
