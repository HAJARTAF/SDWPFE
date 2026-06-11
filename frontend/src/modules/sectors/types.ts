import type { LucideIcon } from "lucide-react";

export type SectorId = "education" | "startup" | "hr" | "custom";

export type SidebarItem = {
  key: string;
  label: string;
  icon: LucideIcon;
};

export type StatWidget = {
  id: string;
  label: string;
  value: string;
  /** % vs last period; negative = down. Omit when no comparison data exists. */
  trend?: number;
  hint: string;
  icon: LucideIcon;
};

export type ChartPoint = { label: string; value: number; secondary?: number };

export type CalendarEvent = {
  /** ISO date YYYY-MM-DD */
  date: string;
  title: string;
  type: string;
};

export type KanbanCol = {
  id: string;
  title: string;
  cards: { id: string; title: string; tag?: string }[];
};

/** One board: used as the sector default and optionally overridden per sidebar view. */
export type KanbanBoard = {
  title: string;
  columns: KanbanCol[];
};

export type TeamMember = {
  name: string;
  role: string;
  status: "online" | "away" | "offline";
  initials: string;
};

export type DocItem = {
  title: string;
  updatedAt: string; // human readable
  kind: string;
};

export type ActivityItem = {
  who: string;
  what: string;
  when: string;
};

/** Student grade row (education). */
export type GradeItem = {
  subject: string;
  title: string;
  grade: string;
  maxGrade: string;
  comment?: string;
  updatedAt: string;
};

/** Teacher / staff comment visible to the student. */
export type StudentCommentItem = {
  from: string;
  subject: string;
  text: string;
  when: string;
};

/**
 * SectorConfig — single source of truth for one sector's dashboard.
 * Add a new sector by adding a new entry to the registry.
 */
export type SectorConfig = {
  id: SectorId;
  name: string;
  tagline: string;
  icon: LucideIcon;
  /** Per-sector theme tokens. Set as CSS vars on the dashboard root. */
  theme: {
    /** oklch primary color */
    primary: string;
    primaryFg: string;
    accent: string;
    /** subtle gradient stop for hero panels */
    glow: string;
  };
  sidebar: SidebarItem[];
  stats: StatWidget[];
  chart: {
    title: string;
    subtitle: string;
    data: ChartPoint[];
    primaryLabel: string;
    secondaryLabel?: string;
  };
  calendar: {
    title: string;
    events: CalendarEvent[];
  };
  /** Default board (overview widget + fallback when a view has no override). */
  kanban: KanbanBoard;
  /**
   * Per-view boards for sidebar keys that render as kanban (tasks, sprint, roadmap, …).
   * Keys must match `sidebar[].key`. Omitted keys use `kanban`.
   */
  kanbanByView?: Partial<Record<string, KanbanBoard>>;
  team: TeamMember[];
  /**
   * Optional per-view people lists. When the user opens a sidebar section
   * whose `key` matches an entry here, the TeamSection renders that list
   * instead of `team`. Useful when a sector has multiple distinct people
   * groups — e.g. Education's "Professors" vs "Students".
   */
  peopleByView?: Partial<Record<string, TeamMember[]>>;
  docs: DocItem[];
  activity: ActivityItem[];
  /** Education: student grades & feedback (read-only for learners). */
  grades?: GradeItem[];
  studentComments?: StudentCommentItem[];
};
