import { useCallback, useEffect, useState } from "react";
import { api, type HrDocument } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

export function HrDocuments({ workspaceId }: { workspaceId: string }) {
  const [docs, setDocs] = useState<HrDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { documents } = await api.hr.listDocuments(workspaceId);
      setDocs(documents);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    await api.hr.uploadDocument(workspaceId, file, { title: title || file.name });
    setFile(null);
    setTitle("");
    await load();
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader title="Documents" description="Contracts, policies, and employee files." />
      <Panel title="Upload">
        <form onSubmit={upload} className="flex flex-wrap gap-2">
          <Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit" disabled={!file}>
            Upload
          </Button>
        </form>
      </Panel>
      <Panel title="Files">
        {docs.length === 0 ? (
          <HrEmpty message="No documents uploaded yet." />
        ) : (
          <ul className="space-y-2 text-sm">
            {docs.map((d) => (
              <li key={d.id} className="flex justify-between gap-2">
                <span>
                  {d.title} <span className="text-muted-foreground">({d.docType})</span>
                </span>
                {d.fileUrl ? (
                  <a
                    className="text-primary underline"
                    href={`${API_URL}${d.fileUrl}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Download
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
