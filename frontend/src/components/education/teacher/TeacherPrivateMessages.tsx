import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Loader2, MessageCircle, Send } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { EducationCohortChat } from "@/components/education/shared/EducationCohortChat";
import { cn } from "@/lib/utils";

type DmRow = {
  id: string;
  name?: string;
  channelKind?: string;
  lastMessagePreview?: string | null;
  unreadCount?: number;
};

export function TeacherPrivateMessages({ workspaceId }: { workspaceId?: string }) {
  const { user } = useAuth();
  const { hub, isOffline } = useTeacherEducation(workspaceId);
  const [links, setLinks] = useState<
    Array<{ studentId: string; studentName: string; parentUserId: string; parentName: string }>
  >([]);
  const [dms, setDms] = useState<DmRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    Array<{ id: string; content: string; senderName: string; isMe: boolean; createdAt: string }>
  >([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [pickStudentId, setPickStudentId] = useState("");
  const [pickLinkKey, setPickLinkKey] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");

  const selectedDm = useMemo(() => dms.find((d) => d.id === selectedId), [dms, selectedId]);

  const loadDms = useCallback(async () => {
    if (!workspaceId || isOffline) return;
    const { conversations } = await api.conversations.listWorkspaceChannels(workspaceId);
    const filtered = conversations.filter(
      (c) =>
        c.channelKind &&
        ["dm_teacher_parent", "dm_teacher_student", "dm_student_parent"].includes(c.channelKind),
    );
    setDms(
      filtered.map((c) => ({
        id: c.id,
        name: c.name,
        channelKind: c.channelKind,
        lastMessagePreview: c.lastMessagePreview,
        unreadCount: c.unreadCount,
      })),
    );
  }, [workspaceId, isOffline]);

  const loadLinks = useCallback(async () => {
    if (!workspaceId || isOffline) return;
    const res = await api.teacherEducation.parentLinks(workspaceId);
    setLinks(res.links);
  }, [workspaceId, isOffline]);

  useEffect(() => {
    void loadDms();
    void loadLinks();
  }, [loadDms, loadLinks]);

  const loadThread = useCallback(
    async (conversationId: string) => {
      if (!user) return;
      setLoading(true);
      try {
        const { messages: raw } = await api.conversations.listMessages(conversationId, {
          limit: 80,
        });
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
      } catch {
        setMessages([]);
      } finally {
        setLoading(false);
      }
    },
    [user],
  );

  useEffect(() => {
    if (selectedId) void loadThread(selectedId);
  }, [selectedId, loadThread]);

  async function openParentDm() {
    if (!workspaceId || isOffline || !pickLinkKey) return;
    const [studentId, parentUserId] = pickLinkKey.split(":");
    if (!studentId || !parentUserId) return;
    await api.teacherEducation.ensureParentThread(workspaceId, {
      studentId,
      parentUserId,
    });
    await loadDms();
  }

  async function openStudentDm() {
    if (!workspaceId || isOffline || !pickStudentId) return;
    await api.teacherEducation.ensureStudentThread(workspaceId, pickStudentId);
    await loadDms();
  }

  async function sendDm() {
    if (!selectedId || !draft.trim()) return;
    setSending(true);
    try {
      await api.conversations.send(selectedId, { content: draft.trim() });
      setDraft("");
      await loadThread(selectedId);
      await loadDms();
    } catch (e) {
      console.error(e);
    } finally {
      setSending(false);
    }
  }

  async function postNote() {
    if (!workspaceId || isOffline || !pickLinkKey || !noteTitle.trim() || !noteBody.trim()) return;
    const [studentId, parentUserId] = pickLinkKey.split(":");
    if (!studentId || !parentUserId) return;
    await api.teacherEducation.createParentNote(workspaceId, {
      studentId,
      parentUserId,
      title: noteTitle.trim(),
      body: noteBody.trim(),
    });
    setNoteTitle("");
    setNoteBody("");
  }

  const cohortName =
    hub.timetable?.className?.trim() ||
    hub.meta?.className?.trim() ||
    hub.documentDestinations?.groups?.[0]?.name ||
    "Class";

  if (!workspaceId) return null;

  return (
    <div className="space-y-4">
      <EducationCohortChat
        workspaceId={workspaceId}
        cohortName={cohortName}
        disabled={isOffline}
      />

      <Panel title="Private messages" subtitle="1:1 threads with parents or individual students">
        {isOffline && (
          <p className="mb-3 text-xs text-muted-foreground">
            Sign in to a workspace to use parent and student direct messages.
          </p>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="text-xs font-medium text-muted-foreground">Message a parent</p>
            <div className="flex flex-wrap gap-2">
              <select
                className="h-9 min-w-[200px] flex-1 rounded-md border border-input bg-background px-2 text-sm"
                value={pickLinkKey}
                onChange={(e) => setPickLinkKey(e.target.value)}
                disabled={isOffline}
              >
                <option value="">Select student / parent…</option>
                {links.map((l) => (
                  <option
                    key={`${l.studentId}:${l.parentUserId}`}
                    value={`${l.studentId}:${l.parentUserId}`}
                  >
                    {l.studentName} — {l.parentName}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                disabled={isOffline || !pickLinkKey}
                onClick={() => void openParentDm()}
              >
                Open chat
              </Button>
            </div>

            <p className="text-xs font-medium text-muted-foreground">Message a student (1:1)</p>
            <div className="flex flex-wrap gap-2">
              <select
                className="h-9 min-w-[200px] flex-1 rounded-md border border-input bg-background px-2 text-sm"
                value={pickStudentId}
                onChange={(e) => setPickStudentId(e.target.value)}
                disabled={isOffline}
              >
                <option value="">Select student…</option>
                {hub.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                disabled={isOffline || !pickStudentId}
                onClick={() => void openStudentDm()}
              >
                Open chat
              </Button>
            </div>

            <div className="rounded-lg border border-border/60 p-3">
              <p className="text-xs font-medium text-muted-foreground">
                Note to parent (saved to student & parent views)
              </p>
              <Input
                className="mt-2"
                placeholder="Title"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                disabled={isOffline}
              />
              <textarea
                className="mt-2 min-h-[72px] w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
                placeholder="Message for the family…"
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                disabled={isOffline}
              />
              <Button
                type="button"
                size="sm"
                className="mt-2"
                disabled={isOffline || !pickLinkKey}
                onClick={() => void postNote()}
              >
                Save note
              </Button>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Your DM threads</p>
            <ScrollArea className="h-[220px] rounded-md border border-border/60">
              <ul className="p-2">
                {dms.length === 0 ? (
                  <li className="px-2 py-6 text-center text-sm text-muted-foreground">
                    No private threads yet.
                  </li>
                ) : (
                  dms.map((d) => (
                    <li key={d.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(d.id)}
                        className={cn(
                          "mb-1 w-full rounded-lg px-3 py-2 text-left text-sm transition-colors",
                          selectedId === d.id ? "bg-[var(--sector-glow)]" : "hover:bg-muted/60",
                        )}
                      >
                        <div className="flex items-center gap-2 font-medium">
                          <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{d.name ?? d.channelKind}</span>
                          {d.unreadCount ? (
                            <span className="ml-auto rounded-full bg-[var(--sector-primary)] px-1.5 py-0 text-[10px] text-[var(--sector-primary-fg)]">
                              {d.unreadCount}
                            </span>
                          ) : null}
                        </div>
                        {d.lastMessagePreview && (
                          <p className="mt-0.5 truncate pl-5 text-[11px] text-muted-foreground">
                            {d.lastMessagePreview}
                          </p>
                        )}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </ScrollArea>
          </div>
        </div>

        {selectedId && (
          <div className="mt-4 rounded-lg border border-border bg-card">
            <div className="border-b border-border px-4 py-2 text-sm font-medium">
              {selectedDm?.name ?? "Conversation"}
            </div>
            <ScrollArea className="h-[280px] p-4">
              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <ul className="space-y-3">
                  {messages.map((m) => (
                    <li key={m.id} className={cn("flex", m.isMe ? "justify-end" : "justify-start")}>
                      <div
                        className={cn(
                          "max-w-[85%] rounded-lg px-3 py-2 text-sm",
                          m.isMe
                            ? "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]"
                            : "bg-muted",
                        )}
                      >
                        {!m.isMe && (
                          <p className="text-[10px] font-medium opacity-80">{m.senderName}</p>
                        )}
                        <p>{m.content}</p>
                        <p className="mt-1 text-[10px] opacity-70">
                          {format(new Date(m.createdAt), "MMM d, HH:mm")}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>
            <form
              className="flex gap-2 border-t border-border p-3"
              onSubmit={(e) => {
                e.preventDefault();
                void sendDm();
              }}
            >
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a message…"
                disabled={isOffline || sending}
              />
              <Button type="submit" size="icon" disabled={isOffline || sending || !draft.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        )}
      </Panel>
    </div>
  );
}
