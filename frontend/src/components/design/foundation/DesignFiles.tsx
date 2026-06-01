import { useRef, useState } from "react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import {
  useDesignFiles,
  useDesignProjects,
  useDesignFoundationMutations,
} from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignFiles({
  workspaceId,
  projectId: fixedProjectId,
}: {
  workspaceId?: string;
  projectId?: string;
}) {
  const projects = useDesignProjects(workspaceId);
  const [projectId, setProjectId] = useState(fixedProjectId ?? "");
  const activeProjectId = fixedProjectId ?? projectId;
  const { data, isLoading, isError, error } = useDesignFiles(workspaceId, activeProjectId || undefined);
  const mutations = useDesignFoundationMutations(workspaceId ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  if (!workspaceId) return <DesignEmpty title="No workspace selected" />;

  async function onUpload(file: File) {
    if (!activeProjectId) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("projectId", activeProjectId);
    await mutations.uploadFile.mutateAsync(fd);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Files</h1>
        {activeProjectId ? (
          <>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onUpload(f);
                e.target.value = "";
              }}
            />
            <Button type="button" onClick={() => inputRef.current?.click()}>
              Upload file
            </Button>
          </>
        ) : null}
      </div>

      {!fixedProjectId && projects.data?.projects?.length ? (
        <select
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
        >
          <option value="">Select project</option>
          {projects.data.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title ?? p.name}
            </option>
          ))}
        </select>
      ) : null}

      {!activeProjectId ? (
        <DesignEmpty title="Select a project" description="Choose a project to upload and list files." />
      ) : isLoading ? (
        <DesignLoading />
      ) : isError ? (
        <DesignError message={error?.message ?? "Failed to load files"} />
      ) : (data?.files?.length ?? 0) === 0 ? (
        <DesignEmpty title="No files yet" description="Upload creative assets for this project." />
      ) : (
        <div className="grid gap-2">
          {data!.files.map((f) => (
            <Panel key={f.id}>
              <div className="flex justify-between gap-2 text-sm">
                <div>
                  <p className="font-medium">{f.fileName}</p>
                  <p className="text-muted-foreground">
                    v{f.version} · {f.folder} · {(f.size ?? 0) / 1024 | 0} KB
                  </p>
                </div>
                <a
                  href={f.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  Open
                </a>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
