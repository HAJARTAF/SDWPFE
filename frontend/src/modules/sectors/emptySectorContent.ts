/**
 * Empty dashboard widgets for sector registry — no fake KPIs, charts, or cards.
 * Used by registry.ts and generic sections (startup / placeholder views).
 */
import type {
  ActivityItem,
  CalendarEvent,
  ChartPoint,
  DocItem,
  KanbanBoard,
  StatWidget,
  TeamMember,
} from "./types";

export const EMPTY_STATS: StatWidget[] = [];

export const EMPTY_CHART = {
  title: "Analytics",
  subtitle: "No data yet",
  data: [] as ChartPoint[],
  primaryLabel: "Value",
};

export const EMPTY_CALENDAR = {
  title: "Calendar",
  events: [] as CalendarEvent[],
};

export const EMPTY_KANBAN: KanbanBoard = {
  title: "Board",
  columns: [],
};

export const EMPTY_TEAM: TeamMember[] = [];
export const EMPTY_DOCS: DocItem[] = [];
export const EMPTY_ACTIVITY: ActivityItem[] = [];

/** Spread onto SectorConfig after sector-specific metadata (sidebar, theme). */
export const EMPTY_SECTOR_WIDGETS = {
  stats: EMPTY_STATS,
  chart: EMPTY_CHART,
  calendar: EMPTY_CALENDAR,
  kanban: EMPTY_KANBAN,
  team: EMPTY_TEAM,
  docs: EMPTY_DOCS,
  activity: EMPTY_ACTIVITY,
};
