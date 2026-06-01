import { useCallback, useEffect, useState } from "react";
import { api, type HrDocument } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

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
      <HrPageHeader title="My documents" description="Contracts, payslips, and HR files shared with you." />
      <Panel title="Files">
        {docs.length === 0 ? (
          <HrEmpty message="No documents available." />
        ) : (
          <ul className="space-y-2 text-sm">
            {docs.map((d) => (
              <li key={d.id} className="flex justify-between">
                <span>{d.title}</span>
                {d.fileUrl ? (
                  <a
                    href={`${API_URL}${d.fileUrl}`}
                    className="text-primary underline"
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
