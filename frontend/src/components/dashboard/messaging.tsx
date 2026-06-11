/**
 * Messagerie interne — canaux par secteur et par rôle (étudiant ≠ professeur, etc.).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Hammer, Loader2, Send } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useStartupProjectOptional } from "@/modules/startup/StartupProjectContext";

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

type StartupProjectRow = {
  id: string;
  title: string;
  conversationId?: string;
};

type MessagingRole = WorkspaceRole | "tenant-admin";

const EMPTY_CHANNEL_EXCLUSIONS: ChannelKind[] = [];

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
  initialConversationId,
  initialProjectId,
  excludeChannelKinds = EMPTY_CHANNEL_EXCLUSIONS,
}: {
  config: SectorConfig;
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  /** Deep-link from project team sheet or notifications */
  initialConversationId?: string;
  initialProjectId?: string;
  /** Hide channels already shown elsewhere (e.g. class cohort chat). */
  excludeChannelKinds?: ChannelKind[];
}) {
  const { user } = useAuth();
  const startupCtx = useStartupProjectOptional();
  const messagingRole: MessagingRole = workspaceContext?.workspaceRole ?? "tenant-admin";
  const isStartupMessaging = config.id === "startup";

  const channelDefs = useMemo(() => {
    const defs = getMessagingChannelsForRole(config.id, messagingRole);
    if (!excludeChannelKinds.length) return defs;
    const hidden = new Set(excludeChannelKinds);
    return defs.filter((d) => !hidden.has(d.channelKind));
  }, [config.id, messagingRole, excludeChannelKinds]);
  const useApi = Boolean(workspaceId && user);

  const [activeKind, setActiveKind] = useState<ChannelKind>(
    channelDefs[0]?.channelKind ?? "general",
  );
  const [channels, setChannels] = useState<ActiveChannel[]>([]);
  const [generalConversationId, setGeneralConversationId] = useState<string | null>(null);
  const [startupProjects, setStartupProjects] = useState<StartupProjectRow[]>([]);
  const [knownProjectConversations, setKnownProjectConversations] = useState<Record<string, string>>(
    {},
  );
  const [activeStartupProjectId, setActiveStartupProjectId] = useState<string | null>(null);
  const [openingProjectId, setOpeningProjectId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pinnedConversationId, setPinnedConversationId] = useState<string | null>(null);
  const [pinnedConversationLabel, setPinnedConversationLabel] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const initialProjectHandled = useRef(false);

  useEffect(() => {
    if (channelDefs.some((c) => c.channelKind === activeKind)) return;
    setActiveKind(channelDefs[0]?.channelKind ?? "general");
  }, [channelDefs, activeKind]);

  const activeDef = channelDefs.find((c) => c.channelKind === activeKind) ?? channelDefs[0];
  const activeChannel = channels.find((c) => c.channelKind === activeKind);
  const activeStartupProject = startupProjects.find((p) => p.id === activeStartupProjectId);

  const activeConversationId = useMemo(() => {
    if (pinnedConversationId) return pinnedConversationId;
    if (isStartupMessaging) {
      if (activeStartupProjectId) return activeStartupProject?.conversationId ?? null;
      return generalConversationId;
    }
    return activeChannel?.conversationId ?? null;
  }, [
    pinnedConversationId,
    isStartupMessaging,
    activeStartupProjectId,
    activeStartupProject?.conversationId,
    generalConversationId,
    activeChannel?.conversationId,
  ]);

  const threadTitle = useMemo(() => {
    if (pinnedConversationLabel) return pinnedConversationLabel;
    if (isStartupMessaging && activeStartupProjectId) return activeStartupProject?.title ?? "Project";
    if (isStartupMessaging) return activeDef?.label ?? "General";
    return activeChannel?.label ?? activeDef?.label;
  }, [
    pinnedConversationLabel,
    isStartupMessaging,
    activeStartupProjectId,
    activeStartupProject?.title,
    activeChannel?.label,
    activeDef?.label,
  ]);

  const threadSubtitle = useMemo(() => {
    if (pinnedConversationLabel) return "Private conversation";
    if (isStartupMessaging && activeStartupProjectId) return "Team chat for this project only";
    return activeDef?.description;
  }, [pinnedConversationLabel, isStartupMessaging, activeStartupProjectId, activeDef?.description]);

  const openProjectChat = useCallback(
    async (projectId: string) => {
      if (!workspaceId) return;
      setActiveStartupProjectId(projectId);
      setPinnedConversationId(null);
      setPinnedConversationLabel(null);
      setActiveKind("general");
      setOpeningProjectId(projectId);
      setError(null);
      try {
        const { conversation } = await api.startup.ensureProjectConversation(workspaceId, projectId);
        setStartupProjects((prev) =>
          prev.map((p) =>
            p.id === projectId ? { ...p, conversationId: conversation.id } : p,
          ),
        );
        setKnownProjectConversations((prev) => ({
          ...prev,
          [projectId]: conversation.id,
        }));
      } catch (e) {
        setError(e instanceof ApiClientError ? e.message : "Could not open project chat.");
      } finally {
        setOpeningProjectId(null);
      }
    },
    [workspaceId],
  );

  const bootstrapApi = useCallback(async () => {
    if (!workspaceId || !user?.id) return;
    setLoadingChannels(true);
    setError(null);
    try {
      const resolved: ActiveChannel[] = [];

      if (isStartupMessaging) {
        const generalRes = await api.conversations.forWorkspace(workspaceId);
        const general = generalRes?.conversation;
        if (!general?.id) {
          throw new ApiClientError("Workspace general channel is unavailable.", 0);
        }

        setGeneralConversationId(general.id);

        let wsConvs: Array<{ id: string; linkedStartupProjectId?: string }> = [];
        try {
          const channelsRes = await api.conversations.listWorkspaceChannels(workspaceId);
          wsConvs = channelsRes?.conversations ?? [];
        } catch {
          /* optional — conversation ids are created on first project open */
        }

        const projectConvByProjectId: Record<string, string> = {};
        for (const c of wsConvs) {
          if (c.linkedStartupProjectId) {
            projectConvByProjectId[c.linkedStartupProjectId] = c.id;
          }
        }
        setKnownProjectConversations(projectConvByProjectId);

        const generalDef = getMessagingChannelsForRole(config.id, messagingRole).find(
          (d) => d.channelKind === "general",
        );
        if (generalDef) {
          resolved.push({
            channelKind: "general",
            conversationId: general.id,
            label: generalDef.label,
          });
        }

        if (initialConversationId) {
          const linkedProject = wsConvs.find(
            (c) => c.id === initialConversationId && c.linkedStartupProjectId,
          );
          if (linkedProject?.linkedStartupProjectId) {
            const linkedId = linkedProject.linkedStartupProjectId;
            setKnownProjectConversations((prev) => ({
              ...prev,
              [linkedId]: linkedProject.id,
            }));
            setActiveStartupProjectId(linkedId);
          } else {
            const inboxRes = await api.conversations.list();
            const found = inboxRes?.conversations?.find((c) => c.id === initialConversationId);
            if (found) {
              const other = found.participants.find((p) => p.id !== user.id);
              setPinnedConversationId(initialConversationId);
              setPinnedConversationLabel(found.name ?? other?.name ?? "Direct message");
            }
          }
        }
      } else {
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

        if (initialConversationId) {
          const inChannels = resolved.find((c) => c.conversationId === initialConversationId);
          if (inChannels) {
            setPinnedConversationId(null);
            setPinnedConversationLabel(null);
            setActiveKind(inChannels.channelKind);
          } else {
            const { conversations: inbox } = await api.conversations.list();
            const found = inbox.find((c) => c.id === initialConversationId);
            if (found) {
              const other = found.participants.find((p) => p.id !== user.id);
              setPinnedConversationId(initialConversationId);
              setPinnedConversationLabel(found.name ?? other?.name ?? "Direct message");
            }
          }
        }
      }

      setChannels(resolved);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Could not load channels.");
    } finally {
      setLoadingChannels(false);
    }
  }, [
    workspaceId,
    user?.id,
    config.id,
    messagingRole,
    isStartupMessaging,
    initialConversationId,
  ]);

  useEffect(() => {
    setActiveStartupProjectId(null);
    setKnownProjectConversations({});
    initialProjectHandled.current = false;
  }, [workspaceId]);

  useEffect(() => {
    if (!isStartupMessaging || !workspaceId) return;

    async function loadProjectRows() {
      let rows = startupCtx?.projects ?? [];
      if (rows.length === 0) {
        try {
          const res = await api.startup.listProjects(workspaceId);
          rows = res?.projects ?? [];
        } catch {
          return;
        }
      }

      setStartupProjects((prev) => {
        const convMap = new Map(prev.map((p) => [p.id, p.conversationId]));
        return rows.map((p) => ({
          id: p.id,
          title: p.title,
          conversationId: convMap.get(p.id) ?? knownProjectConversations[p.id],
        }));
      });
    }

    void loadProjectRows();
  }, [isStartupMessaging, workspaceId, startupCtx?.projects, knownProjectConversations]);

  useEffect(() => {
    if (useApi) void bootstrapApi();
    else {
      setChannels((prev) => (prev.length === 0 ? prev : []));
      setMessages((prev) => (prev.length === 0 ? prev : []));
      setGeneralConversationId(null);
      setStartupProjects((prev) => (prev.length === 0 ? prev : []));
    }
  }, [useApi, bootstrapApi]);

  useEffect(() => {
    if (!useApi || !isStartupMessaging || !initialProjectId || loadingChannels) return;
    if (initialProjectHandled.current) return;
    initialProjectHandled.current = true;
    void openProjectChat(initialProjectId);
  }, [useApi, isStartupMessaging, initialProjectId, loadingChannels, openProjectChat]);

  const loadMessages = useCallback(async () => {
    if (!useApi) {
      setMessages((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const convId = activeConversationId;
    if (!convId) {
      setMessages((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    setLoadingMessages(true);
    try {
      const { messages: raw } = await api.conversations.listMessages(convId, {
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
      await api.conversations.markRead(convId);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Could not load messages.");
    } finally {
      setLoadingMessages(false);
    }
  }, [useApi, user?.id, activeConversationId]);

  useEffect(() => {
    if (!useApi) return;
    if (isStartupMessaging && loadingChannels) return;
    if (!isStartupMessaging && channels.length === 0 && !pinnedConversationId) return;
    if (!activeConversationId) return;
    void loadMessages();
  }, [
    activeConversationId,
    channels.length,
    loadMessages,
    useApi,
    pinnedConversationId,
    isStartupMessaging,
    loadingChannels,
  ]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (activeDef?.readOnly && !pinnedConversationId) return;
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    if (!useApi) {
      setSending(false);
      return;
    }

    const convId = activeConversationId;
    if (!convId) {
      setSending(false);
      return;
    }

    try {
      await api.conversations.send(convId, { content: text });
      setDraft("");
      await loadMessages();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  function selectGeneral() {
    setPinnedConversationId(null);
    setPinnedConversationLabel(null);
    setActiveStartupProjectId(null);
    setActiveKind("general");
  }

  const threadIcon = isStartupMessaging && activeStartupProjectId ? Hammer : activeDef?.icon;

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

      {isStartupMessaging && useApi ? (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label htmlFor="startup-messaging-project" className="text-sm font-medium">
                Project team chat
              </Label>
              <Select
                value={activeStartupProjectId ?? "general"}
                onValueChange={(value) => {
                  if (value === "general") selectGeneral();
                  else void openProjectChat(value);
                }}
                disabled={loadingChannels || Boolean(openingProjectId)}
              >
                <SelectTrigger id="startup-messaging-project" className="w-full max-w-lg">
                  <SelectValue placeholder="Choose a project…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General — everyone in the workspace</SelectItem>
                  {startupProjects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {startupProjects.length === 0
                  ? "No projects assigned to you yet. Use General for workspace-wide chat."
                  : "Pick a project to open a private chat with its assigned team only."}
              </p>
            </div>
            {openingProjectId ? (
              <div className="flex items-center gap-2 pb-1 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Opening project chat…
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="grid min-h-[min(70vh,640px)] gap-0 overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[minmax(220px,280px)_1fr]">
        {isStartupMessaging ? (
          <StartupChannelList
            generalDef={channelDefs.find((d) => d.channelKind === "general")}
            projects={startupProjects}
            activeProjectId={activeStartupProjectId}
            generalActive={!activeStartupProjectId && !pinnedConversationId}
            loading={loadingChannels}
            openingProjectId={openingProjectId}
            onSelectGeneral={selectGeneral}
            onSelectProject={(id) => void openProjectChat(id)}
          />
        ) : (
          <ChannelList
            defs={channelDefs}
            activeKind={activeKind}
            onSelect={(kind) => {
              setPinnedConversationId(null);
              setPinnedConversationLabel(null);
              setActiveKind(kind);
            }}
            loading={loadingChannels}
          />
        )}
        <ThreadPanel
          def={activeDef}
          iconOverride={threadIcon}
          titleOverride={threadTitle}
          subtitleOverride={threadSubtitle}
          messages={messages}
          loading={loadingMessages || Boolean(openingProjectId && activeStartupProjectId === openingProjectId)}
          draft={draft}
          onDraftChange={setDraft}
          onSend={handleSend}
          sending={sending}
          readOnly={pinnedConversationId ? false : activeDef?.readOnly === true}
          conversationReady={Boolean(activeConversationId)}
          bottomRef={bottomRef}
          demoMode={!useApi}
        />
      </div>
    </div>
  );
}

function StartupChannelList({
  generalDef,
  projects,
  activeProjectId,
  generalActive,
  loading,
  openingProjectId,
  onSelectGeneral,
  onSelectProject,
}: {
  generalDef?: MessagingChannelDef;
  projects: StartupProjectRow[];
  activeProjectId: string | null;
  generalActive: boolean;
  loading: boolean;
  openingProjectId: string | null;
  onSelectGeneral: () => void;
  onSelectProject: (projectId: string) => void;
}) {
  const GeneralIcon = generalDef?.icon;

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
          ) : (
            <>
              {generalDef && GeneralIcon ? (
                <li>
                  <button
                    type="button"
                    onClick={onSelectGeneral}
                    className={cn(
                      "mb-1 w-full rounded-lg px-3 py-2.5 text-left transition-colors",
                      generalActive
                        ? "bg-[var(--sector-glow)] text-[var(--sector-primary)]"
                        : "hover:bg-muted/60",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <GeneralIcon className="h-4 w-4 shrink-0" />
                      <span className="text-sm font-medium">{generalDef.label}</span>
                    </div>
                    <p className="mt-0.5 pl-6 text-[11px] leading-snug text-muted-foreground">
                      {generalDef.description}
                    </p>
                  </button>
                </li>
              ) : null}

              <li className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Projects
              </li>
              {projects.length === 0 ? (
                <li className="px-3 py-4 text-center text-sm text-muted-foreground">
                  No projects yet.
                </li>
              ) : (
                projects.map((project) => {
                  const active = activeProjectId === project.id;
                  const opening = openingProjectId === project.id;
                  return (
                    <li key={project.id}>
                      <button
                        type="button"
                        onClick={() => onSelectProject(project.id)}
                        disabled={opening}
                        className={cn(
                          "mb-1 w-full rounded-lg px-3 py-2.5 text-left transition-colors",
                          active
                            ? "bg-[var(--sector-glow)] text-[var(--sector-primary)]"
                            : "hover:bg-muted/60",
                        )}
                      >
                        <div className="flex items-center gap-2">
                          {opening ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                          ) : (
                            <Hammer className="h-4 w-4 shrink-0" />
                          )}
                          <span className="truncate text-sm font-medium">{project.title}</span>
                        </div>
                        <p className="mt-0.5 pl-6 text-[11px] leading-snug text-muted-foreground">
                          Project team chat
                        </p>
                      </button>
                    </li>
                  );
                })
              )}
            </>
          )}
        </ul>
      </ScrollArea>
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
  iconOverride,
  titleOverride,
  subtitleOverride,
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
  iconOverride?: MessagingChannelDef["icon"];
  titleOverride?: string;
  subtitleOverride?: string;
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
  if (!def && !titleOverride) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Sélectionnez un canal.
      </div>
    );
  }

  const Icon = iconOverride ?? def?.icon;
  const heading = titleOverride ?? def?.label ?? "Chat";
  const subtitle = subtitleOverride ?? def?.description;

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        {Icon ? (
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
          >
            <Icon className="h-4 w-4" />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{heading}</div>
          {subtitle ? (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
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
            placeholder={`Message — ${heading}…`}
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
