/**
 * Messagerie par rôle — canaux visibles et libellés (miroir de backend sectorMessaging.js).
 */
import type { SectorId } from "./types";
import type { WorkspaceRole } from "@/lib/api";
import {
  getMessagingChannels,
  type ChannelKind,
  type MessagingChannelDef,
} from "./messagingChannels";

const ALL = "*";

type ChannelVis = ChannelKind[] | typeof ALL;

const SECTOR_MESSAGING: Record<
  SectorId,
  Partial<Record<WorkspaceRole | "tenant-admin", ChannelVis>>
> = {
  education: {
    "tenant-admin": ALL,
    owner: ALL,
    admin: ALL,
    manager: [],
    teacher: [
      "general",
      "class",
      "dm_teacher_parent",
      "dm_student_parent",
      "dm_teacher_student",
    ],
    member: ["general", "class"],
    student: ["general", "class", "dm_teacher_student", "dm_student_parent"],
    viewer: [
      "general",
      "dm_teacher_parent",
      "dm_student_parent",
      "dm_teacher_student",
    ],
  },
  design: {
    "tenant-admin": ALL,
    owner: ALL,
    admin: ALL,
    manager: ["general", "creative", "client", "team"],
    member: ["general", "creative", "team"],
    teacher: ["general", "creative", "team"],
    student: ["general", "creative"],
    viewer: ["general", "client"],
  },
  startup: {
    "tenant-admin": ALL,
    owner: ALL,
    admin: ALL,
    manager: ["general", "team", "product"],
    member: ["general", "team", "product"],
    teacher: ["general", "product", "team"],
    student: ["general", "team"],
    viewer: ["general", "investors"],
  },
  hr: {
    "tenant-admin": ALL,
    owner: ALL,
    admin: ALL,
    manager: ["general", "team", "recruitment"],
    member: ["general", "team", "recruitment"],
    teacher: ["general", "team"],
    student: ["general"],
    viewer: ["general"],
  },
  custom: {
    "tenant-admin": ALL,
    owner: ALL,
    admin: ALL,
    manager: ["general", "project", "team"],
    member: ["general", "project", "team"],
    teacher: ["general", "team"],
    student: ["general"],
    viewer: ["general", "project"],
  },
};

/** Canaux consultation seule par rôle (ex. annonces établissement pour les étudiants). */
const READ_ONLY_CHANNELS: Partial<
  Record<SectorId, Partial<Record<WorkspaceRole | "tenant-admin", ChannelKind[]>>>
> = {
  education: {
    student: ["general"],
    viewer: ["general"],
  },
};

/** Libellés adaptés au rôle (même canal technique, expérience différente). */
const ROLE_PRESENTATION: Partial<
  Record<
    SectorId,
    Partial<
      Record<
        WorkspaceRole | "tenant-admin",
        Partial<Record<ChannelKind, Pick<MessagingChannelDef, "label" | "description">>>
      >
    >
  >
> = {
  education: {
    student: {
      general: {
        label: "School announcements",
        description: "Official information and reminders",
      },
      class: {
        label: "My class",
        description: "Homework, courses, and questions for your cohort",
      },
    },
    teacher: {
      class: {
        label: "My class / Cohort",
        description: "Announcements and updates for your group",
      },
    },
  },
  design: {
    viewer: {
      client: {
        label: "Client channel",
        description: "Approvals and feedback on deliverables",
      },
    },
    student: {
      creative: {
        label: "Creative studio",
        description: "Briefs and feedback on your work",
      },
    },
  },
  startup: {
    viewer: {
      investors: {
        label: "Investor updates",
        description: "Reporting and investor questions",
      },
    },
    student: {
      team: {
        label: "Product team",
        description: "Onboarding and assigned tasks",
      },
    },
  },
};

function resolveAllowedKinds(
  sectorId: SectorId,
  role: WorkspaceRole | "tenant-admin",
): Set<ChannelKind> | "all" {
  const effectiveSector = sectorId === "design" ? "custom" : sectorId;
  const table = SECTOR_MESSAGING[effectiveSector] ?? SECTOR_MESSAGING.custom;
  const vis = table[role];
  if (vis === ALL || (Array.isArray(vis) && (vis as readonly string[]).includes("*"))) return "all";
  if (Array.isArray(vis) && vis.length === 0) return new Set();
  return new Set(vis ?? ["general"]);
}

function applyRolePresentation(
  channels: MessagingChannelDef[],
  sectorId: SectorId,
  role: WorkspaceRole | "tenant-admin",
): MessagingChannelDef[] {
  const effectiveSector = sectorId === "design" ? "custom" : sectorId;
  const overrides = ROLE_PRESENTATION[effectiveSector]?.[role];
  if (!overrides) return channels;
  return channels.map((ch) => {
    const o = overrides[ch.channelKind];
    if (!o) return ch;
    return { ...ch, ...o };
  });
}

export function getMessagingChannelsForRole(
  sectorId: SectorId,
  role: WorkspaceRole | "tenant-admin",
): MessagingChannelDef[] {
  const all = getMessagingChannels(sectorId);
  const allowed = resolveAllowedKinds(sectorId, role);
  const filtered = allowed === "all" ? all : all.filter((c) => allowed.has(c.channelKind));
  return applyReadOnlyFlags(applyRolePresentation(filtered, sectorId, role), sectorId, role);
}

export function canAccessMessagingChannel(
  sectorId: SectorId,
  role: WorkspaceRole | "tenant-admin",
  channelKind: ChannelKind,
): boolean {
  const allowed = resolveAllowedKinds(sectorId, role);
  if (allowed === "all") return true;
  if (allowed.size === 0) return false;
  const kind = channelKind || "general";
  return allowed.has(kind);
}

export function canWriteToMessagingChannel(
  sectorId: SectorId,
  role: WorkspaceRole | "tenant-admin",
  channelKind: ChannelKind,
): boolean {
  if (!canAccessMessagingChannel(sectorId, role, channelKind)) return false;
  const effectiveSector = sectorId === "design" ? "custom" : sectorId;
  const readOnly = READ_ONLY_CHANNELS[effectiveSector]?.[role];
  return !(readOnly?.includes(channelKind) ?? false);
}

function applyReadOnlyFlags(
  channels: MessagingChannelDef[],
  sectorId: SectorId,
  role: WorkspaceRole | "tenant-admin",
): MessagingChannelDef[] {
  return channels.map((ch) => ({
    ...ch,
    readOnly: !canWriteToMessagingChannel(sectorId, role, ch.channelKind),
  }));
}
