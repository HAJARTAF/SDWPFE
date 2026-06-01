import { useCallback, useEffect, useState } from "react";
import { api, type StartupDocument } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";

export function StartupReports({
  workspaceId,
  canGenerate,
}: {
  workspaceId: string;
  canGenerate?: boolean;
}) {
  const [documents, setDocuments] = useState<StartupDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.startup.listDocuments(workspaceId);
      setDocuments(
        res.documents.filter(
          (d) => d.docType === "investor" || d.docType === "pitch" || d.investorVisible,
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function generate() {
    setGenerating(true);
    try {
      await api.startup.generateInvestorReport(workspaceId);
      load();
    } finally {
      setGenerating(false);
    }
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Investors"
        title="Reports"
        description="Progress reports and investor-facing documents."
      />
      {canGenerate ? (
        <Button onClick={generate} disabled={generating}>
          {generating ? "Generating…" : "Generate investor report"}
        </Button>
      ) : null}
      {documents.length === 0 ? (
        <StartupEmpty message="No investor reports yet." />
      ) : (
        <ul className="space-y-3">
          {documents.map((d) => (
            <Panel key={d.id}>
              <h3 className="font-semibold">{d.title}</h3>
              <p className="text-xs text-muted-foreground mt-1">{d.docType}</p>
              {d.content ? (
                <pre className="mt-3 max-h-48 overflow-auto rounded bg-muted/50 p-3 text-xs whitespace-pre-wrap">
                  {d.content.slice(0, 1200)}
                  {d.content.length > 1200 ? "…" : ""}
                </pre>
              ) : null}
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
