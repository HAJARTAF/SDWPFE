import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Mail, MessageCircle, Users } from "lucide-react";
import type { StartupProject, StartupTeam } from "@/lib/api";
import { api, ApiClientError } from "@/lib/api";
import { notify } from "@/lib/feedback";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export type ProjectTeamMember = {
  id: string;
  name: string;
  email?: string;
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function StartupProjectTeamSheet({
  open,
  onOpenChange,
  project,
  team,
  members,
  workspaceId,
  sector,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: StartupProject | null;
  team: StartupTeam | null;
  members: ProjectTeamMember[];
  workspaceId: string;
  sector: string;
}) {
  const navigate = useNavigate({ from: "/dashboard/$sector" });
  const [openingChat, setOpeningChat] = useState(false);
  const [contactingId, setContactingId] = useState<string | null>(null);

  async function openMessages(conversationId?: string) {
    navigate({
      to: "/dashboard/$sector",
      params: { sector },
      search: (prev) => ({
        ...prev,
        view: "messages",
        projectId: project?.id ?? prev.projectId,
        conversation: conversationId ?? prev.conversation,
      }),
    });
    onOpenChange(false);
  }

  async function handleOpenTeamChat() {
    if (!project) return;
    setOpeningChat(true);
    try {
      const { conversations } = await api.conversations.listWorkspaceChannels(workspaceId);
      const linked = conversations.find(
        (c) => c.linkedStartupProjectId && String(c.linkedStartupProjectId) === project.id,
      );
      if (linked) {
        await openMessages(linked.id);
        return;
      }
      const byName = conversations.find(
        (c) =>
          c.channelKind === "project" &&
          c.name?.toLowerCase().includes(project.title.toLowerCase()),
      );
      if (byName) {
        await openMessages(byName.id);
        return;
      }
      notify.info(
        "Open Messaging → Project chat, or ask your team leader to assign this project to a team.",
      );
      await openMessages();
    } catch (err) {
      notify.error(err instanceof ApiClientError ? err.message : "Could not open team chat");
    } finally {
      setOpeningChat(false);
    }
  }

  async function handleContactMember(member: ProjectTeamMember) {
    setContactingId(member.id);
    try {
      const { conversation } = await api.conversations.create({
        type: "direct",
        participantIds: [member.id],
      });
      await openMessages(conversation.id);
    } catch (err) {
      notify.error(err instanceof ApiClientError ? err.message : "Could not start conversation");
    } finally {
      setContactingId(null);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            {team?.name ?? "Project team"}
          </SheetTitle>
          <SheetDescription>
            {project
              ? `People working on ${project.title} with you.`
              : "Team members for this project."}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 flex flex-1 flex-col gap-4 overflow-hidden">
          {team?.description ? (
            <p className="text-sm text-muted-foreground">{team.description}</p>
          ) : null}

          <Button
            type="button"
            className="w-full"
            disabled={openingChat || members.length === 0}
            onClick={() => void handleOpenTeamChat()}
          >
            {openingChat ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <MessageCircle className="mr-2 h-4 w-4" />
            )}
            Message team
          </Button>

          <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
            {members.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">
                No team assigned yet. A team leader can assign this project under Teams.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {members.map((member) => (
                  <li key={member.id} className="flex items-center gap-3 p-3">
                    <Avatar className="h-9 w-9">
                      <AvatarFallback className="text-xs">{initials(member.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{member.name}</p>
                      {member.email ? (
                        <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {member.email ? (
                        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                          <a href={`mailto:${member.email}`} title={`Email ${member.name}`}>
                            <Mail className="h-4 w-4" />
                          </a>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={contactingId === member.id}
                        onClick={() => void handleContactMember(member)}
                      >
                        {contactingId === member.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          "Message"
                        )}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
