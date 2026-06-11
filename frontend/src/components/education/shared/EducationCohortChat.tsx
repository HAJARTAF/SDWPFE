import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2, Send, Users } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type ChatMessage = {
  id: string;
  content: string;
  senderName: string;
  isMe: boolean;
  createdAt: string;
};

export function EducationCohortChat({
  workspaceId,
  cohortName = "Class cohort",
  disabled = false,
}: {
  workspaceId?: string;
  cohortName?: string;
  disabled?: boolean;
}) {
  const { user } = useAuth();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [bootstrapping, setBootstrapping] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);

  const channelLabel = cohortName.trim() || "Class cohort";

  const loadMessages = useCallback(async () => {
    if (!conversationId || !user) return;
    setLoadingMessages(true);
    try {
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
    } catch {
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }, [conversationId, user]);

  useEffect(() => {
    if (!workspaceId || disabled) {
      setConversationId(null);
      return;
    }
    let cancelled = false;
    setBootstrapping(true);
    api.conversations
      .ensureChannel(workspaceId, {
        channelKind: "class",
        name: `${channelLabel} — group chat`,
      })
      .then(({ conversation }) => {
        if (!cancelled) setConversationId(conversation.id);
      })
      .catch(() => {
        if (!cancelled) setConversationId(null);
      })
      .finally(() => {
        if (!cancelled) setBootstrapping(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, channelLabel, disabled]);

  useEffect(() => {
    if (conversationId) void loadMessages();
  }, [conversationId, loadMessages]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!conversationId || !draft.trim() || sending) return;
    setSending(true);
    try {
      await api.conversations.send(conversationId, { content: draft.trim() });
      setDraft("");
      await loadMessages();
    } finally {
      setSending(false);
    }
  }

  if (!workspaceId) return null;

  return (
    <Panel
      title="Class cohort"
      subtitle={`Group chat with everyone in ${channelLabel} — teachers and students`}
    >
      <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
        <Users className="h-3.5 w-3.5" />
        Messages here are visible to the whole class.
      </div>

      <div className="rounded-lg border border-border bg-card">
        <div className="border-b border-border px-4 py-2 text-sm font-medium">
          {channelLabel}
        </div>
        <ScrollArea className="h-[320px] p-4">
          {bootstrapping || loadingMessages ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : messages.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No messages yet. Say hello to your class.
            </p>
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
        <form className="flex gap-2 border-t border-border p-3" onSubmit={(e) => void sendMessage(e)}>
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message the class…"
            disabled={disabled || bootstrapping || !conversationId || sending}
          />
          <Button
            type="submit"
            size="icon"
            disabled={disabled || bootstrapping || !conversationId || sending || !draft.trim()}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </Panel>
  );
}
