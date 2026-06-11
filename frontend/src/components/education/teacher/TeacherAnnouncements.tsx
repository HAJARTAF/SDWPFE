import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Archive, Edit2, Search, Trash2 } from "lucide-react";
import { notify } from "@/lib/feedback";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { api, type TeacherAnnouncement } from "@/lib/api";

export function TeacherAnnouncements({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, isOffline, createAnnouncement, refresh } =
    useTeacherEducation(workspaceId);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [audience, setAudience] = useState("students");
  const [posting, setPosting] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<TeacherAnnouncement | null>(null);

  const history = hub.announcementHistory ?? hub.announcements;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((item) => {
      const status = item.status ?? "published";
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (!q) return true;
      return `${item.title} ${item.content}`.toLowerCase().includes(q);
    });
  }, [history, search, statusFilter]);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      notify.warning("Title and content are required.", { id: "announcement-validation" });
      return;
    }
    setPosting(true);
    try {
      const body = {
        title: title.trim(),
        content: content.trim(),
        audience,
        audienceTargets: [{ type: audience }],
      };
      if (editing && workspaceId) {
        await api.teacherEducation.updateAnnouncement(workspaceId, editing.id, body);
        notify.success("Announcement updated", { id: "announcement-save" });
      } else {
        await createAnnouncement(body);
        notify.success("Announcement published", { id: "announcement-save" });
      }
      setTitle("");
      setContent("");
      setAudience("students");
      setEditing(null);
      await refresh();
    } catch (err) {
      notify.apiError(err, "Could not save announcement.", { id: "announcement-save-error" });
    } finally {
      setPosting(false);
    }
  }

  function startEdit(item: TeacherAnnouncement) {
    setEditing(item);
    setTitle(item.title);
    setContent(item.content);
    const target = item.audienceTargets?.[0]?.type ?? item.audience ?? "students";
    setAudience(target === "all" ? "all" : target);
  }

  async function archiveAnnouncement(item: TeacherAnnouncement) {
    if (!workspaceId) return;
    try {
      await api.teacherEducation.archiveAnnouncement(workspaceId, item.id);
      notify.success("Announcement archived", { id: "announcement-archive" });
      await refresh();
    } catch (err) {
      notify.apiError(err, "Could not archive announcement.", { id: "announcement-archive-error" });
    }
  }

  async function deleteAnnouncement(item: TeacherAnnouncement) {
    if (!workspaceId) return;
    try {
      await api.teacherEducation.deleteAnnouncement(workspaceId, item.id);
      notify.success("Announcement deleted", { id: "announcement-delete" });
      await refresh();
    } catch (err) {
      notify.apiError(err, "Could not delete announcement.", { id: "announcement-delete-error" });
    }
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading announcements...</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Announcements</h1>
        <p className="text-sm text-muted-foreground">
          Publish targeted updates and manage announcement history.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(280px,380px)_1fr]">
        <Panel
          title={editing ? "Edit announcement" : "New announcement"}
          subtitle="Targeted audience"
        >
          <form className="space-y-3" onSubmit={handlePost}>
            <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              disabled={isOffline}
            >
              <option value="students">Students</option>
              <option value="parents">Parents</option>
              <option value="teachers">Teachers</option>
              <option value="all">Entire department</option>
            </select>
            <textarea
              className="flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="Content"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={posting || isOffline} className="flex-1">
                {posting ? "Saving..." : editing ? "Update" : "Publish"}
              </Button>
              {editing ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditing(null);
                    setTitle("");
                    setContent("");
                  }}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
          </form>
        </Panel>

        <Panel title="Announcements history" subtitle={`${filtered.length} matching item(s)`}>
          <div className="mb-4 flex flex-wrap gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Search announcements"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">No announcements match your filters.</p>
          ) : (
            <ul className="space-y-4">
              {filtered.map((item) => (
                <li key={item.id} className="rounded-lg border border-border/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">{item.title}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {format(new Date(item.createdAt), "MMM d, yyyy - h:mm a")}
                        {item.audienceTargets?.[0]?.type
                          ? ` - ${item.audienceTargets[0].type}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Badge variant={item.status === "archived" ? "secondary" : "default"}>
                        {item.status ?? "published"}
                      </Badge>
                      <Button variant="ghost" size="icon" onClick={() => startEdit(item)}>
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => void archiveAnnouncement(item)}
                        disabled={item.status === "archived"}
                      >
                        <Archive className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => void deleteAnnouncement(item)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                    {item.content}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
