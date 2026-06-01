import { useState } from "react";
import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";

export function TeacherAnnouncements({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, isOffline, createAnnouncement } = useTeacherEducation(workspaceId);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [posting, setPosting] = useState(false);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setPosting(true);
    try {
      await createAnnouncement({ title: title.trim(), content: content.trim() });
      setTitle("");
      setContent("");
    } finally {
      setPosting(false);
    }
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading announcements…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Announcements</h1>
        <p className="text-sm text-muted-foreground">
          Class updates, reminders, and schedule changes
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <Panel title="New announcement" subtitle="Students are notified instantly">
          <form className="space-y-3" onSubmit={handlePost}>
            <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <textarea
              className="flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="Content"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
            <Button type="submit" disabled={posting || isOffline} className="w-full">
              {posting ? "Posting…" : isOffline ? "Sign in to post" : "Publish"}
            </Button>
          </form>
        </Panel>

        <Panel title="Published" subtitle={`${hub.announcements.length} in this workspace`}>
          {hub.announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No announcements yet.</p>
          ) : (
            <ul className="space-y-4">
              {hub.announcements.map((a) => (
                <li key={a.id} className="rounded-lg border border-border/60 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">{a.title}</h3>
                    {a.pinned && <Badge>Pinned</Badge>}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap">
                    {a.content}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {format(new Date(a.createdAt), "MMM d, yyyy · h:mm a")}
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
