import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2, Send } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";

export function StudentFamily({ workspaceId }: { workspaceId?: string }) {
  const { hub } = useStudentEducation(workspaceId);
  const { user } = useAuth();
  const [family, setFamily] = useState<Awaited<
    ReturnType<typeof api.studentEducation.familyHub>
  > | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedConv, setSelectedConv] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    Array<{ id: string; content: string; senderName: string; isMe: boolean; createdAt: string }>
  >([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const data = await api.studentEducation.familyHub(workspaceId);
      setFamily(data);
    } catch {
      setFamily(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadThread = useCallback(
    async (conversationId: string) => {
      if (!user) return;
      const { messages: raw } = await api.conversations.listMessages(conversationId, { limit: 80 });
      setMessages(
        [...raw].reverse().map((m) => {
          const sender = m.senderId as { id?: string; name?: string } | string;
          const senderId = typeof sender === "object" ? sender?.id : sender;
          const senderName = typeof sender === "object" && sender?.name ? sender.name : "User";
          return {
            id: m.id,
            content: m.content,
            senderName,
            isMe: String(senderId) === String(user.id),
            createdAt: m.createdAt,
          };
        }),
      );
      await api.conversations.markRead(conversationId);
    },
    [user],
  );

  useEffect(() => {
    if (selectedConv) void loadThread(selectedConv);
  }, [selectedConv, loadThread]);

  async function openParentChat(parentId: string) {
    if (!workspaceId) return;
    const { conversation } = await api.studentEducation.ensureParentThread(workspaceId, parentId);
    await load();
    setSelectedConv(conversation.id);
  }

  async function sendMsg() {
    if (!selectedConv || !draft.trim()) return;
    setSending(true);
    try {
      await api.conversations.send(selectedConv, { content: draft.trim() });
      setDraft("");
      await loadThread(selectedConv);
      await load();
    } finally {
      setSending(false);
    }
  }

  if (!workspaceId) return null;
  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading family hub…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Family & teachers</h1>
        <p className="text-sm text-muted-foreground">
          Parents linked by administration, your professors, and private chats
        </p>
      </div>

      {(hub.professors?.length ?? 0) > 0 && (
        <Panel title="Your professors" subtitle="Teaching staff in this class workspace">
          <ul className="grid gap-2 sm:grid-cols-2">
            {hub.professors!.map((t) => (
              <li key={t.id} className="rounded-lg border border-border/60 px-3 py-2 text-sm">
                <p className="font-medium">{t.name}</p>
                {t.courses?.length ? (
                  <p className="text-xs text-muted-foreground">{t.courses.join(", ")}</p>
                ) : (
                  <p className="text-xs capitalize text-muted-foreground">{t.role}</p>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Linked parents" subtitle="Assigned by administration">
          {family?.parents?.length ? (
            <ul className="space-y-2">
              {family.parents.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2"
                >
                  <span className="text-sm font-medium">{p.name}</span>
                  <Button size="sm" variant="outline" onClick={() => void openParentChat(p.id)}>
                    Message
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No parent account linked yet.</p>
          )}
        </Panel>

        <Panel title="Messages from teachers" subtitle="Notes posted for your family">
          {family?.teacherNotes?.length ? (
            <ul className="space-y-3">
              {family.teacherNotes.map((n) => (
                <li key={n.id} className="rounded-lg border border-border/60 p-3 text-sm">
                  <p className="font-medium">{n.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {n.teacherName} · {format(new Date(n.createdAt), "MMM d, yyyy")}
                  </p>
                  <p className="mt-2 text-muted-foreground">{n.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No teacher notes yet.</p>
          )}
        </Panel>
      </div>

      <Panel title="Chats with teachers" subtitle="Open a direct thread with an instructor">
        <p className="mb-3 text-xs text-muted-foreground">
          Use names from your graded work to reach teachers who have published feedback. Full
          directory is available from your school admin.
        </p>
        {family?.teacherThreads && family.teacherThreads.length > 0 && (
          <ul className="mb-4 space-y-1">
            {family.teacherThreads.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className="text-sm text-[var(--sector-primary)] underline-offset-2 hover:underline"
                  onClick={() => setSelectedConv(t.id)}
                >
                  {t.teacherName}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Tip: open <strong>Messaging</strong> to use class channels; this section is for 1:1
          threads you have already started.
        </p>
      </Panel>

      {selectedConv && (
        <Panel title="Conversation">
          <ScrollArea className="mb-3 h-[240px] rounded-md border border-border/60 p-3">
            <ul className="space-y-2">
              {messages.map((m) => (
                <li key={m.id} className={cn("flex", m.isMe ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[88%] rounded-lg px-3 py-2 text-sm",
                      m.isMe
                        ? "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]"
                        : "bg-muted",
                    )}
                  >
                    {!m.isMe && (
                      <p className="text-[10px] font-medium opacity-80">{m.senderName}</p>
                    )}
                    <p>{m.content}</p>
                  </div>
                </li>
              ))}
            </ul>
          </ScrollArea>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void sendMsg();
            }}
          >
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Type a message…"
            />
            <Button type="submit" size="sm" disabled={sending || !draft.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </Panel>
      )}
    </div>
  );
}
