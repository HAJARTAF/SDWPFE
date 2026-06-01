/**
 * Messagerie interne — canaux par secteur et par rôle (étudiant ≠ professeur, etc.).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import type { SectorConfig } from "@/modules/sectors/types";
import { type ChannelKind, type MessagingChannelDef } from "@/modules/sectors/messagingChannels";
import { getMessagingChannelsForRole } from "@/modules/sectors/messagingAccess";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import type { WorkspaceRole } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

type ThreadMessage = {
  id: string;
  content: string;
  senderName: string;
  isMe: boolean;
  createdAt: string;
};

type ActiveChannel = {
  channelKind: ChannelKind;
  conversationId: string;
  label: string;
};

type MessagingRole = WorkspaceRole | "tenant-admin";

function formatTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function MessagingSection({
  config,
  workspaceId,
  workspaceContext,
}: {
  config: SectorConfig;
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
}) {
  const { user } = useAuth();
  const messagingRole: MessagingRole = workspaceContext?.workspaceRole ?? "tenant-admin";

  const channelDefs = useMemo(
    () => getMessagingChannelsForRole(config.id, messagingRole),
    [config.id, messagingRole],
  );
  const useApi = Boolean(workspaceId && user);

  const [activeKind, setActiveKind] = useState<ChannelKind>(
    channelDefs[0]?.channelKind ?? "general",
  );
  const [channels, setChannels] = useState<ActiveChannel[]>([]);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (channelDefs.some((c) => c.channelKind === activeKind)) return;
    setActiveKind(channelDefs[0]?.channelKind ?? "general");
  }, [channelDefs, activeKind]);

  const activeDef = channelDefs.find((c) => c.channelKind === activeKind) ?? channelDefs[0];
  const activeChannel = channels.find((c) => c.channelKind === activeKind);

  const bootstrapApi = useCallback(async () => {
    if (!workspaceId || !user) return;
    setLoadingChannels(true);
    setError(null);
    try {
      const resolved: ActiveChannel[] = [];
      for (const def of channelDefs) {
        if (def.channelKind === "general") {
          const { conversation } = await api.conversations.forWorkspace(workspaceId);
          resolved.push({
            channelKind: "general",
            conversationId: conversation.id,
            label: def.label,
          });
        } else {
          const { conversation } = await api.conversations.ensureChannel(workspaceId, {
            channelKind: def.channelKind,
            name: def.label,
          });
          resolved.push({
            channelKind: def.channelKind,
            conversationId: conversation.id,
            label: def.label,
          });
        }
      }
      setChannels(resolved);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Could not load channels.");
    } finally {
      setLoadingChannels(false);
    }
  }, [workspaceId, user, channelDefs]);

  useEffect(() => {
    if (useApi) void bootstrapApi();
    else {
      setChannels([]);
      setMessages([]);
    }
  }, [useApi, bootstrapApi, channelDefs]);

  const loadMessages = useCallback(async () => {
    if (!activeDef) return;

    if (!useApi) {
      setMessages([]);
      return;
    }

    const conv = channels.find((c) => c.channelKind === activeKind);
    if (!conv) return;

    setLoadingMessages(true);
    setError(null);
    try {
      const { messages: raw } = await api.conversations.listMessages(conv.conversationId, {
        limit: 80,
      });
      const mapped: ThreadMessage[] = [...raw].reverse().map((m) => {
        const sender = m.senderId as { id?: string; name?: string } | string;
        const senderId = typeof sender === "object" ? sender?.id : sender;
        const senderName = typeof sender === "object" && sender?.name ? sender.name : "User";
        return {
          id: m.id,
          content: m.content,
          senderName,
          isMe: String(senderId) === String(user?.id),
          createdAt: m.createdAt,
        };
      });
      setMessages(mapped);
      await api.conversations.markRead(conv.conversationId);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Could not load messages.");
    } finally {
      setLoadingMessages(false);
    }
  }, [useApi, config.id, messagingRole, activeKind, channels, activeDef, user?.id]);

  useEffect(() => {
    if (useApi && channels.length === 0) return;
    void loadMessages();
  }, [activeKind, channels.length, loadMessages, useApi]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (activeDef?.readOnly) return;
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    if (!useApi) {
      setSending(false);
      return;
    }

    const conv = channels.find((c) => c.channelKind === activeKind);
    if (!conv) {
      setSending(false);
      return;
    }

    try {
      await api.conversations.send(conv.conversationId, { content: text });
      setDraft("");
      await loadMessages();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Messaging</h2>
          <p className="text-sm text-muted-foreground">
            {workspaceContext ? (
              <>
                <span className="font-medium text-foreground">{workspaceContext.roleLabel}</span>
                {" · "}
                channels for your role
              </>
            ) : (
              <>
                Channels for <span className="font-medium text-foreground">{config.name}</span>
              </>
            )}
            {useApi
              ? " · messages saved on the server"
              : " · sign in and open a workspace to message"}
          </p>
        </div>
      </div>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="grid min-h-[min(70vh,640px)] gap-0 overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[minmax(220px,280px)_1fr]">
        <ChannelList
          defs={channelDefs}
          activeKind={activeKind}
          onSelect={setActiveKind}
          loading={loadingChannels}
        />
        <ThreadPanel
          def={activeDef}
          messages={messages}
          loading={loadingMessages}
          draft={draft}
          onDraftChange={setDraft}
          onSend={handleSend}
          sending={sending}
          readOnly={activeDef?.readOnly === true}
          conversationReady={Boolean(activeChannel)}
          bottomRef={bottomRef}
          demoMode={!useApi}
        />
      </div>
    </div>
  );
}

function ChannelList({
  defs,
  activeKind,
  onSelect,
  loading,
}: {
  defs: MessagingChannelDef[];
  activeKind: ChannelKind;
  onSelect: (k: ChannelKind) => void;
  loading: boolean;
}) {
  return (
    <div className="border-b border-border lg:border-b-0 lg:border-r">
      <div className="border-b border-border px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Channels
      </div>
      <ScrollArea className="h-[min(60vh,520px)]">
        <ul className="p-2">
          {loading ? (
            <li className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </li>
          ) : defs.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">
              No channels available for your role.
            </li>
          ) : (
            defs.map((def) => {
              const Icon = def.icon;
              const active = def.channelKind === activeKind;
              return (
                <li key={def.channelKind}>
                  <button
                    type="button"
                    onClick={() => onSelect(def.channelKind)}
                    className={cn(
                      "mb-1 w-full rounded-lg px-3 py-2.5 text-left transition-colors",
                      active
                        ? "bg-[var(--sector-glow)] text-[var(--sector-primary)]"
                        : "hover:bg-muted/60",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="text-sm font-medium">{def.label}</span>
                      {def.readOnly ? (
                        <Badge variant="outline" className="ml-auto text-[9px] px-1 py-0">
                          Lecture seule
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 pl-6 text-[11px] leading-snug text-muted-foreground">
                      {def.description}
                    </p>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </ScrollArea>
    </div>
  );
}

function ThreadPanel({
  def,
  messages,
  loading,
  draft,
  onDraftChange,
  onSend,
  sending,
  readOnly,
  conversationReady,
  bottomRef,
  demoMode,
}: {
  def?: MessagingChannelDef;
  messages: ThreadMessage[];
  loading: boolean;
  draft: string;
  onDraftChange: (v: string) => void;
  onSend: (e: React.FormEvent) => void;
  sending: boolean;
  readOnly: boolean;
  conversationReady: boolean;
  bottomRef: React.RefObject<HTMLDivElement | null>;
  demoMode: boolean;
}) {
  if (!def) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Sélectionnez un canal.
      </div>
    );
  }

  const Icon = def.icon;
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{def.label}</div>
          <p className="text-xs text-muted-foreground">{def.description}</p>
        </div>
        {readOnly && (
          <Badge variant="secondary" className="shrink-0 text-[10px]">
            Lecture seule
          </Badge>
        )}
        {demoMode && (
          <Badge variant="secondary" className="shrink-0 text-[10px]">
            Démo
          </Badge>
        )}
      </div>

      <ScrollArea className="flex-1 px-4">
        <div className="space-y-3 py-4">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : messages.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {readOnly
                ? "Aucune annonce pour le moment."
                : "Aucun message. Écrivez le premier dans ce canal."}
            </p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={cn("flex", m.isMe ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm",
                    m.isMe
                      ? "rounded-br-md bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]"
                      : "rounded-bl-md border border-border bg-muted/40",
                  )}
                >
                  {!m.isMe && (
                    <div className="mb-0.5 text-[10px] font-semibold opacity-80">
                      {m.senderName}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  <div
                    className={cn(
                      "mt-1 text-[10px]",
                      m.isMe ? "text-right opacity-70" : "text-muted-foreground",
                    )}
                  >
                    {formatTime(m.createdAt)}
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {readOnly ? (
        <p className="border-t border-border px-4 py-3 text-center text-xs text-muted-foreground">
          Canal en lecture seule — vous pouvez consulter les annonces, pas y répondre.
        </p>
      ) : (
        <form onSubmit={onSend} className="flex gap-2 border-t border-border p-3">
          <Input
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder={`Message — ${def.label}…`}
            disabled={!conversationReady || sending}
            className="flex-1"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!conversationReady || sending || !draft.trim()}
            style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      )}
    </div>
  );
}
