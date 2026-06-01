import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { api, type DesignClient } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { toast } from "sonner";
import { PmLoading } from "./PmLayout";

export function PmClientDetailSheet({
  workspaceId,
  clientId,
  open,
  onOpenChange,
  onUpdated,
}: {
  workspaceId: string;
  clientId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    companyName: "",
    industry: "",
    website: "",
    notes: "",
    primaryContactName: "",
  });

  const detailQuery = useQuery({
    queryKey: ["pm-client-detail", workspaceId, clientId],
    queryFn: () => api.designPm.getClient(workspaceId, clientId!),
    enabled: Boolean(workspaceId && clientId && open),
  });

  const detail = detailQuery.data;

  function startEdit(c: DesignClient) {
    setForm({
      companyName: c.companyName,
      industry: c.industry ?? "",
      website: c.website ?? "",
      notes: c.notes ?? "",
      primaryContactName: c.primaryContactName ?? "",
    });
    setEditing(true);
  }

  async function handleSave() {
    if (!clientId || !form.companyName.trim()) return;
    setSaving(true);
    try {
      await api.designPm.updateClient(workspaceId, clientId, form);
      toast.success("Client updated");
      setEditing(false);
      void detailQuery.refetch();
      onUpdated();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!clientId) return;
    if (!confirm("Archive this client? They will be hidden from the client list.")) return;
    try {
      await api.designPm.archiveClient(workspaceId, clientId);
      toast.success("Client archived");
      onOpenChange(false);
      onUpdated();
      void queryClient.invalidateQueries({ queryKey: ["pm-clients", workspaceId] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Archive failed");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {detailQuery.isLoading ? (
          <PmLoading />
        ) : !detail ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Client not found.</p>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>{detail.client.companyName}</SheetTitle>
              <p className="text-left text-sm text-muted-foreground">
                {detail.client.industry || "No industry"} · {detail.projects.length} projects
              </p>
            </SheetHeader>

            <div className="mt-4 flex flex-wrap gap-2">
              {!editing ? (
                <Button variant="outline" size="sm" onClick={() => startEdit(detail.client)}>
                  Edit
                </Button>
              ) : (
                <Button size="sm" disabled={saving} onClick={() => void handleSave()}>
                  Save
                </Button>
              )}
              <Button variant="destructive" size="sm" onClick={() => void handleArchive()}>
                Archive
              </Button>
            </div>

            {editing ? (
              <div className="mt-4 space-y-3">
                <div>
                  <Label>Company</Label>
                  <Input
                    value={form.companyName}
                    onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Industry</Label>
                  <Input
                    value={form.industry}
                    onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Website</Label>
                  <Input
                    value={form.website}
                    onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Primary contact</Label>
                  <Input
                    value={form.primaryContactName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, primaryContactName: e.target.value }))
                    }
                  />
                </div>
                <div>
                  <Label>Notes</Label>
                  <Textarea
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  />
                </div>
              </div>
            ) : null}

            <div className="mt-6 space-y-6">
              <Panel title="Linked projects">
                {detail.projects.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No active projects.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {detail.projects.map((p) => (
                      <li
                        key={p.id}
                        className="flex justify-between rounded-lg border px-3 py-2"
                      >
                        <span>{p.name}</span>
                        <Badge variant="outline" className="capitalize">
                          {p.status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Activity history">
                {detail.activities.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No activity yet.</p>
                ) : (
                  <ul className="max-h-48 space-y-2 overflow-y-auto text-sm">
                    {detail.activities.slice(0, 15).map((a) => (
                      <li key={a.id} className="border-b border-border/40 pb-2">
                        <p className="font-medium">{a.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.actorName}
                          {a.createdAt
                            ? ` · ${format(new Date(a.createdAt), "MMM d, h:mm a")}`
                            : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Approvals">
                {detail.approvals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No approvals.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {detail.approvals.slice(0, 8).map((a) => (
                      <li key={a.id} className="flex justify-between rounded-lg border px-3 py-2">
                        <span>{a.title ?? a.entityType ?? "Approval"}</span>
                        <Badge variant="outline">{a.status}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Files & deliverables">
                {detail.deliverables.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No files yet.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {detail.deliverables.map((d) => (
                      <li key={d.id} className="rounded-lg border px-3 py-2">
                        <p className="font-medium">{d.title}</p>
                        {d.fileUrl ? (
                          <a
                            href={d.fileUrl}
                            className="text-xs text-[var(--sector-primary)]"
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
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
