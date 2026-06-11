import { useEffect, useState } from "react";
import { format } from "date-fns";
import { api, type HrDocument } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import {
  fileNameFromUrl,
  formatHrDestination,
  formatHrDocType,
} from "@/modules/hr/documentLabels";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

function DocumentRow({ doc }: { doc: HrDocument }) {
  const fileName = fileNameFromUrl(doc.fileUrl);
  const sharedOn = doc.createdAt
    ? format(new Date(doc.createdAt), "MMM d, yyyy")
    : null;

  return (
    <li className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium leading-snug">{doc.title}</h3>
            <Badge variant="secondary" className="shrink-0 font-normal">
              {formatHrDocType(doc.docType)}
            </Badge>
          </div>

          <dl className="grid gap-1 text-sm text-muted-foreground">
            {sharedOn ? (
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <div>
                  <dt className="sr-only">Shared on</dt>
                  <dd>Shared on {sharedOn}</dd>
                </div>
                <div>
                  <dt className="sr-only">Distribution</dt>
                  <dd>{formatHrDestination(doc.destinationType)}</dd>
                </div>
              </div>
            ) : null}
            {fileName && fileName !== doc.title ? (
              <div>
                <dt className="sr-only">File</dt>
                <dd>File: {fileName}</dd>
              </div>
            ) : null}
            {doc.content?.trim() ? (
              <div>
                <dt className="font-medium text-foreground">Note from HR</dt>
                <dd className="mt-0.5 whitespace-pre-wrap">{doc.content.trim()}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        {doc.fileUrl ? (
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <a href={`${API_URL}${doc.fileUrl}`} target="_blank" rel="noreferrer">
              Download
            </a>
          </Button>
        ) : null}
      </div>
    </li>
  );
}

export function EmployeeDocuments({ workspaceId }: { workspaceId: string }) {
  const [docs, setDocs] = useState<HrDocument[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { documents } = await api.hr.listDocuments(workspaceId);
        if (!cancelled) setDocs(documents);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="My documents"
        description="Contracts, payslips, and HR files shared with you."
      />
      <Panel title="Files">
        {docs.length === 0 ? (
          <HrEmpty message="No documents available." />
        ) : (
          <ul className="space-y-3">
            {docs.map((d) => (
              <DocumentRow key={d.id} doc={d} />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
