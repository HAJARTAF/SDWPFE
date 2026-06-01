import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { usePmHub } from "@/modules/design/usePmHub";
import { PmClientDetailSheet } from "./PmClientDetailSheet";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";

export function PmClients({ workspaceId }: { workspaceId?: string }) {
  const { refresh, isOffline } = usePmHub(workspaceId);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const clientsQuery = useQuery({
    queryKey: ["pm-clients", workspaceId],
    queryFn: () => api.designPm.listClients(workspaceId!),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  if (clientsQuery.isLoading) return <PmLoading />;
  const clients = clientsQuery.data?.clients ?? [];

  async function handleCreate() {
    if (!workspaceId || !name.trim()) {
      toast.error("Company name is required");
      return;
    }
    setSaving(true);
    try {
      await api.designPm.createClient(workspaceId, {
        companyName: name.trim(),
        industry,
      });
      toast.success("Client created");
      setName("");
      setIndustry("");
      await clientsQuery.refetch();
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create client");
    } finally {
      setSaving(false);
    }
  }

  function refreshClients() {
    void clientsQuery.refetch();
    void refresh();
  }

  return (
    <PmPage>
      {isOffline || clientsQuery.isError ? <PmOfflineBanner /> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Client management</h1>
          <p className="text-sm text-muted-foreground">
            CRUD, profiles, linked projects, activity, and deliverables from live data.
          </p>
        </div>
      </div>
      {!isOffline && (
        <Panel title="Add client">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label>Company</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>Industry</Label>
              <Input value={industry} onChange={(e) => setIndustry(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button disabled={saving} onClick={() => void handleCreate()}>
                <Plus className="mr-2 h-4 w-4" /> Add
              </Button>
            </div>
          </div>
        </Panel>
      )}
      {clients.length === 0 ? (
        <p className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          No clients yet. Add a client to link projects and deliverables.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {clients.map((c) => (
            <button
              key={c.id}
              type="button"
              className="rounded-xl border bg-card p-5 text-left transition-colors hover:border-[var(--sector-primary)]"
              onClick={() => setSelectedId(c.id)}
            >
              <h3 className="font-semibold">{c.companyName}</h3>
              {c.industry ? <p className="text-sm text-muted-foreground">{c.industry}</p> : null}
              <Badge className="mt-2" variant="secondary">
                {c.projectCount ?? 0} projects
              </Badge>
            </button>
          ))}
        </div>
      )}

      {workspaceId ? (
        <PmClientDetailSheet
          workspaceId={workspaceId}
          clientId={selectedId}
          open={Boolean(selectedId)}
          onOpenChange={(o) => !o && setSelectedId(null)}
          onUpdated={refreshClients}
        />
      ) : null}
    </PmPage>
  );
}
