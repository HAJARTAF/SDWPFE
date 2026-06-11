import type { LucideIcon } from "lucide-react";
import { MessageSquare, Users, Briefcase, UserPlus, Hammer } from "lucide-react";
import type { SectorId } from "./types";

/** Stable key stored on Conversation.channelKind in the API. */
export type ChannelKind =
  | "general"
  | "project"
  | "team"
  | "staff"
  | "teacher_staff"
  | "teacher_parent"
  /** Shared parent–teacher channel (non-DM). */
  | "class"
  /** Workspace DM variants (1:1 threads). */
  | "dm_teacher_parent"
  | "dm_student_parent"
  | "dm_teacher_student"
  | "recruitment"
  | "product"
  | "investors";

export interface MessagingChannelDef {
  channelKind: ChannelKind;
  label: string;
  description: string;
  icon: LucideIcon;
  /** When true, the user can read but not post (e.g. student on announcements). */
  readOnly?: boolean;
}

const GENERAL: MessagingChannelDef = {
  channelKind: "general",
  label: "General",
  description: "Everyone in the workspace",
  icon: MessageSquare,
};

const BY_SECTOR: Record<SectorId, MessagingChannelDef[]> = {
  education: [
    GENERAL,
    {
      channelKind: "class",
      label: "Class group chat",
      description: "Group chat with teachers and students in your cohort",
      icon: Users,
    },
  ],
  startup: [
    GENERAL,
  ],
  custom: [
    GENERAL,
    {
      channelKind: "project",
      label: "Project",
      description: "Discussion for the active project",
      icon: Hammer,
    },
    {
      channelKind: "team",
      label: "Team",
      description: "Internal team coordination",
      icon: Users,
    },
  ],
  hr: [
    GENERAL,
    {
      channelKind: "team",
      label: "People ops",
      description: "Internal coordination for HR operations",
      icon: Users,
    },
    {
      channelKind: "recruitment",
      label: "Recruitment",
      description: "Hiring pipeline and candidate discussions",
      icon: UserPlus,
    },
  ],
};

export function getMessagingChannels(sectorId: SectorId): MessagingChannelDef[] {
  return BY_SECTOR[sectorId] ?? [GENERAL];
}

export function getChannelDef(
  sectorId: SectorId,
  channelKind: ChannelKind,
): MessagingChannelDef | undefined {
  return getMessagingChannels(sectorId).find((c) => c.channelKind === channelKind);
}
