/**
 * Dashboard "sections" — one component per kind of view.
 *
 * Each sector defines a sidebar (in `registry.ts`) with arbitrary keys
 * ("tasks", "clients", "blueprints", etc.). We don't build a bespoke page for
 * every key — instead we group keys into a small set of "kinds" and render
 * one rich view per kind, themed by the current sector.
 *
 * Adding a new sidebar key in a sector? Just map it in `SECTION_KIND` below.
 * If no mapping is found, the user gets a clean placeholder page instead of
 * a dead button.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Filter, Plus, Search, Upload, UserPlus, Inbox } from "lucide-react";
import { SectorPlaceholder } from "@/components/dashboard/SectorPlaceholder";
import { EmptyState } from "@/components/dashboard/EmptyState";
import type {
  SectorConfig,
  SidebarItem,
  KanbanCol,
  CalendarEvent,
  DocItem,
  ActivityItem,
  TeamMember,
  KanbanBoard,
  GradeItem,
  StudentCommentItem,
} from "@/modules/sectors/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth";
import { api, ApiClientError, type WorkspaceRole } from "@/lib/api";
import { getInviteRoleOptions } from "@/modules/sectors/inviteRoles";
import {
  getInviteDashboardVisibility,
  SECTOR_OVERVIEW_BY_ROLE,
} from "@/modules/sectors/dashboardAccess";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { isWorkspaceAdmin, canWrite, isLearnerReadOnly } from "@/lib/workspaceAccess";
import {
  Panel,
  StatCard,
  AnalyticsChart,
  CalendarWidget,
  KanbanPreview,
  TeamWidget,
  DocumentsWidget,
  ActivityFeed,
} from "./widgets";
import { MessagingSection } from "./messaging";
import {
  StudentHome,
  StudentCalendar,
  StudentAnnouncements,
  StudentAssignments,
  StudentExams,
  StudentGrades,
  StudentAttendance,
  StudentDocuments,
  StudentNotifications,
  StudentMessages,
} from "@/components/education/student";
import {
  TeacherHome,
  TeacherCalendar,
  TeacherAssignments,
  TeacherExamsGrades,
  TeacherStudents,
  TeacherAttendance,
  TeacherAnnouncements,
  TeacherDocuments,
  TeacherPrivateMessages,
} from "@/components/education/teacher";
import { EducationRequestsPanel } from "@/components/education/shared/EducationRequestsPanel";
import {
  AdminHome,
  AdminGradesGroups,
  AdminGroupDashboard,
  AdminStudents,
  AdminProfessors,
  AdminParents,
  AdminAttendanceGrades,
  AdminExamsByGroup,
  AdminRequests,
  AdminExamsGrades,
  AdminAnalytics,
  AdminAnnouncements,
  AdminCalendar,
  AdminTimetableEditor,
  AdminTimetableHub,
  AdminTeacherTimetableEditor,
  AdminGradeValidation,
} from "@/components/education/admin";
import {
  ParentHome,
  ParentTimetable,
  ParentPrivateMessages,
  ParentAssignments,
  ParentExams,
  ParentGrades,
  ParentAttendance,
  ParentAnnouncements,
  ParentNotifications,
} from "@/components/education/parent";
import { StartupSection } from "@/components/startup";
import { WorkspaceRoadmap } from "@/components/roadmap/WorkspaceRoadmap";
import { HRSection } from "@/components/hr/HRSection";
import {
  CustomHome,
  CustomKanban,
  CustomTasks,
  CustomCalendar,
  CustomProjects,
  CustomTeam,
  CustomDocuments,
  CustomAnalytics,
  CustomNotifications,
  CustomWidgets,
  CustomDailyLog,
  CustomResources,
  CustomApprovals,
  CustomTeamActivity,
  CustomMemberCalendars,
  CustomProjectDetail,
} from "@/components/custom";

function cloneKanban(cols: KanbanCol[]): KanbanCol[] {
  return JSON.parse(JSON.stringify(cols)) as KanbanCol[];
}

function newCardId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `card-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/* -------------------------------------------------------------------------- */
/* Section kind mapping                                                       */
/* -------------------------------------------------------------------------- */

export type SectionKind =
  | "overview"
  | "board"
  | "calendar"
  | "team"
  | "docs"
  | "grades"
  | "comments"
  | "messages"
  | "analytics"
  | "activity"
  | "placeholder";

/**
 * Map sidebar.key -> section kind. Anything missing falls back to placeholder.
 */
const SECTION_KIND: Record<string, SectionKind> = {
  overview: "overview",

  // Kanban-style boards
  projects: "board",
  board: "board",
  widgets: "placeholder",
  notifications: "placeholder",
  sprint: "board",
  sprints: "board",
  tasks: "board",
  hiring: "board",
  roadmap: "board",
  product: "board",
  assignments: "board",
  bugs: "board",

  // Calendar-style schedules
  calendar: "calendar",
  timetable: "calendar",
  content: "calendar",
  attendance: "placeholder",
  leaves: "calendar",
  visits: "calendar",

  // People / lists of cards with avatars
  team: "team",
  employees: "team",
  professors: "team",
  students: "team",
  clients: "team",
  investors: "team",

  // Document / file repositories
  documents: "docs",
  blueprints: "docs",
  assets: "docs",
  courses: "docs",
  exams: "docs",
  grades: "grades",
  comments: "comments",

  // Payroll / finance — metrics + activity style dashboard
  payroll: "analytics",

  // Analytics / metrics
  analytics: "analytics",
  kpi: "analytics",
  git: "analytics",

  // Activity / announcements
  announcements: "activity",

  // Internal messaging
  messages: "messages",
  // (anything else -> "placeholder")
};

export function getSectionKind(viewKey: string): SectionKind {
  return SECTION_KIND[viewKey] ?? "placeholder";
}

/* -------------------------------------------------------------------------- */
/* Section header                                                             */
/* -------------------------------------------------------------------------- */

function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Hero strip (overview only)                                                 */
/* -------------------------------------------------------------------------- */

function HeroStrip({
  config,
  workspaceContext,
}: {
  config: SectorConfig;
  workspaceContext?: WorkspaceContext;
}) {
  const roleCopy = workspaceContext
    ? SECTOR_OVERVIEW_BY_ROLE[config.id]?.[workspaceContext.workspaceRole]
    : undefined;

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-card p-6">
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          background: "radial-gradient(ellipse at top right, var(--sector-glow), transparent 60%)",
        }}
      />
      <div className="relative">
        <div className="flex flex-wrap items-center gap-x-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          <span>{config.name}</span>
          {workspaceContext ? (
            <>
              <span>·</span>
              <span style={{ color: "var(--sector-primary)" }}>{workspaceContext.roleLabel}</span>
              <span className="normal-case">— {workspaceContext.workspace.name}</span>
            </>
          ) : (
            <span> workspace</span>
          )}
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
          {roleCopy?.title ?? config.tagline}
        </h1>
        {roleCopy?.subtitle ? (
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">{roleCopy.subtitle}</p>
        ) : null}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* OVERVIEW — the existing dashboard content, just moved here                 */
/* -------------------------------------------------------------------------- */

function OverviewSection({
  config,
  workspaceContext,
}: {
  config: SectorConfig;
  workspaceContext?: WorkspaceContext;
}) {
  const vis = workspaceContext?.access.dashboardVisibility;
  const showAnalytics = !workspaceContext || vis?.includes("*") || vis?.includes("analytics");
  const showTeamBlock =
    !workspaceContext || vis?.includes("*") || isWorkspaceAdmin(workspaceContext.workspaceRole);

  const hasStats = config.stats.length > 0;
  const hasChart = config.chart.data.length > 0;
  const hasCalendar = config.calendar.events.length > 0;
  const hasKanban = config.kanban.columns.some((c) => c.cards.length > 0);
  const hasTeam = config.team.length > 0;
  const hasDocs = config.docs.length > 0;
  const hasActivity = config.activity.length > 0;
  const allEmpty =
    !hasStats && !hasChart && !hasCalendar && !hasKanban && !hasTeam && !hasDocs && !hasActivity;

  return (
    <>
      <HeroStrip config={config} workspaceContext={workspaceContext} />

      {allEmpty ? (
        <EmptyState
          title="No overview data yet"
          description="Use the sidebar to open sector features backed by your workspace API, or create projects and tasks in this workspace."
        />
      ) : (
        <>
          {hasStats ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {config.stats.map((s) => (
                <StatCard key={s.id} stat={s} />
              ))}
            </div>
          ) : null}

          {hasChart || hasCalendar ? (
            <div className={`grid gap-4 ${showAnalytics && hasChart ? "lg:grid-cols-3" : ""}`}>
              {showAnalytics && hasChart ? (
                <AnalyticsChart
                  title={config.chart.title}
                  subtitle={config.chart.subtitle}
                  data={config.chart.data}
                  primaryLabel={config.chart.primaryLabel}
                  secondaryLabel={config.chart.secondaryLabel}
                />
              ) : null}
              {hasCalendar ? (
                <CalendarWidget title={config.calendar.title} events={config.calendar.events} />
              ) : null}
            </div>
          ) : null}

          {showTeamBlock && (hasKanban || hasTeam) ? (
            <div className="grid gap-4 lg:grid-cols-3">
              {hasKanban ? (
                <KanbanPreview title={config.kanban.title} columns={config.kanban.columns} />
              ) : (
                <EmptyState
                  title="No board data"
                  description="Create a project to see tasks here."
                />
              )}
              {hasTeam ? (
                <TeamWidget members={config.team} />
              ) : (
                <EmptyState
                  title="No team members"
                  description="Invite people to this workspace from the app hub."
                />
              )}
            </div>
          ) : null}

          {hasDocs || hasActivity ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {hasDocs ? (
                <DocumentsWidget docs={config.docs} />
              ) : (
                <EmptyState
                  title="No documents"
                  description="Upload or create documents in your sector tools."
                />
              )}
              {hasActivity ? (
                <ActivityFeed items={config.activity} />
              ) : (
                <EmptyState
                  title="No recent activity"
                  description="Activity appears when your team uses the workspace."
                />
              )}
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* BOARD — expanded kanban, used for Tasks / Sprint / Projects / Roadmap ...  */
/* -------------------------------------------------------------------------- */

function resolveKanbanForView(config: SectorConfig, viewKey: string): KanbanBoard {
  return config.kanbanByView?.[viewKey] ?? config.kanban;
}

function BoardSection({
  config,
  item,
  workspaceContext,
}: {
  config: SectorConfig;
  item: SidebarItem;
  workspaceContext?: WorkspaceContext;
}) {
  const readOnly = isLearnerReadOnly(workspaceContext) || !canWrite(workspaceContext, "tasksWrite");
  const board = useMemo(() => resolveKanbanForView(config, item.key), [config, item.key]);
  const [columns, setColumns] = useState<KanbanCol[]>(() => cloneKanban(board.columns));
  const [hiddenColIds, setHiddenColIds] = useState<Set<string>>(() => new Set());
  const [filterOpen, setFilterOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  /** When set, "New card" targets this column until submit or close */
  const [presetColId, setPresetColId] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState("");
  const [newTag, setNewTag] = useState("");
  const [newColumnId, setNewColumnId] = useState(() => columns[0]?.id ?? "");

  useEffect(() => {
    const nextBoard = resolveKanbanForView(config, item.key);
    setColumns(cloneKanban(nextBoard.columns));
    setHiddenColIds(new Set());
    setPresetColId(null);
    setFilterOpen(false);
    setNewOpen(false);
    setNewTitle("");
    setNewTag("");
  }, [config, item.key]);

  useEffect(() => {
    if (columns.length && !columns.some((c) => c.id === newColumnId)) {
      setNewColumnId(columns[0].id);
    }
  }, [columns, newColumnId]);

  const visibleCols = useMemo(
    () => columns.filter((c) => !hiddenColIds.has(c.id)),
    [columns, hiddenColIds],
  );
  const totalCards = visibleCols.reduce((n, c) => n + c.cards.length, 0);
  const targetColId = presetColId ?? newColumnId;

  if (!columns.length || totalCards === 0) {
    return (
      <>
        <SectionHeader
          title={item.label}
          subtitle={`${board.title} · no items in the database yet`}
        />
        <EmptyState
          title="No tasks on this board"
          description="This view has no saved tasks. Use your sector workspace (projects or custom board) to create real data in MongoDB."
        />
      </>
    );
  }

  function addCard() {
    const title = newTitle.trim();
    if (!title || !targetColId) return;
    setColumns((prev) =>
      prev.map((col) =>
        col.id !== targetColId
          ? col
          : {
              ...col,
              cards: [...col.cards, { id: newCardId(), title, tag: newTag.trim() || undefined }],
            },
      ),
    );
    setNewTitle("");
    setNewTag("");
    setPresetColId(null);
    setNewOpen(false);
  }

  function openNewForColumn(colId: string) {
    setNewColumnId(colId);
    setPresetColId(colId);
    setNewOpen(true);
  }

  return (
    <>
      <SectionHeader
        title={item.label}
        subtitle={
          readOnly
            ? `${board.title} · consultation uniquement`
            : `${board.title} · ${totalCards} items across ${visibleCols.length} column(s) visible`
        }
        action={
          readOnly ? undefined : (
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setFilterOpen(true)}>
                <Filter className="mr-2 h-4 w-4" /> Filter
              </Button>
              <Button
                type="button"
                size="sm"
                style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
                onClick={() => {
                  setPresetColId(null);
                  setNewOpen(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" /> New
              </Button>
            </div>
          )
        }
      />

      <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Filter columns</SheetTitle>
            <SheetDescription>
              Show or hide whole columns on this board. Your choices apply only in this browser
              session.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-3">
            {columns.map((col) => (
              <label
                key={col.id}
                className="flex cursor-pointer items-center gap-3 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted/40"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input"
                  checked={!hiddenColIds.has(col.id)}
                  onChange={(e) => {
                    setHiddenColIds((prev) => {
                      const next = new Set(prev);
                      if (e.target.checked) next.delete(col.id);
                      else next.add(col.id);
                      return next;
                    });
                  }}
                />
                <span className="font-medium">{col.title}</span>
                <Badge variant="secondary" className="ml-auto text-[10px]">
                  {col.cards.length}
                </Badge>
              </label>
            ))}
          </div>
          <SheetFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setHiddenColIds(new Set())}
            >
              Show all columns
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet
        open={newOpen}
        onOpenChange={(open) => {
          setNewOpen(open);
          if (!open) setPresetColId(null);
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>New card</SheetTitle>
            <SheetDescription>
              Add an item to this board. Data stays in your session until the live API is connected.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="board-card-title" className="text-sm font-medium">
                Title
              </label>
              <Input
                id="board-card-title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="What needs to be done?"
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="board-card-tag" className="text-sm font-medium">
                Tag (optional)
              </label>
              <Input
                id="board-card-tag"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="Team, label…"
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="board-card-col" className="text-sm font-medium">
                Column
              </label>
              <select
                id="board-card-col"
                value={targetColId}
                onChange={(e) => {
                  setNewColumnId(e.target.value);
                  setPresetColId(null);
                }}
                disabled={!!presetColId}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {columns.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.title}
                  </option>
                ))}
              </select>
              {presetColId && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Pinned to the column you clicked.
                </p>
              )}
            </div>
          </div>
          <SheetFooter className="mt-6 gap-2 sm:flex-col">
            <Button
              type="button"
              className="w-full"
              style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
              onClick={addCard}
              disabled={!newTitle.trim()}
            >
              Add card
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {visibleCols.length === 0 ? (
        <Panel className="py-12 text-center text-sm text-muted-foreground">
          All columns are hidden. Open <strong>Filter</strong> to show something again.
        </Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleCols.map((col) => (
            <div key={col.id} className="rounded-xl border border-border bg-muted/20 p-3">
              <div className="mb-3 flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {col.title}
                </h3>
                <Badge variant="secondary" className="h-5 px-2 text-[10px]">
                  {col.cards.length}
                </Badge>
              </div>
              <div className="space-y-2">
                {col.cards.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                    No items
                  </div>
                ) : (
                  col.cards.map((card) => (
                    <div
                      key={card.id}
                      className="cursor-grab rounded-md border border-border bg-card p-3 text-sm shadow-sm transition-all hover:-translate-y-0.5 hover:border-[var(--sector-primary)]/40"
                    >
                      <div className="font-medium leading-snug">{card.title}</div>
                      {card.tag && (
                        <Badge
                          variant="outline"
                          className="mt-2 h-5 border-[var(--sector-primary)]/30 px-1.5 text-[10px]"
                          style={{ color: "var(--sector-primary)" }}
                        >
                          {card.tag}
                        </Badge>
                      )}
                    </div>
                  ))
                )}
                {!readOnly ? (
                  <button
                    type="button"
                    className="w-full rounded-md border border-dashed border-border py-2 text-xs text-muted-foreground transition-colors hover:bg-muted/30 hover:text-foreground"
                    onClick={() => openNewForColumn(col.id)}
                  >
                    + Add card
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* CALENDAR — schedule + events list                                          */
/* -------------------------------------------------------------------------- */

function CalendarSection({
  config,
  item,
  workspaceContext,
}: {
  config: SectorConfig;
  item: SidebarItem;
  workspaceContext?: WorkspaceContext;
}) {
  const readOnly =
    isLearnerReadOnly(workspaceContext) || !canWrite(workspaceContext, "calendarWrite");
  const [events, setEvents] = useState<CalendarEvent[]>(() => [...config.calendar.events]);
  const [eventOpen, setEventOpen] = useState(false);
  const [evTitle, setEvTitle] = useState("");
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evType, setEvType] = useState("Meeting");

  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => a.date.localeCompare(b.date)),
    [events],
  );

  function addEvent() {
    const title = evTitle.trim();
    if (!title) return;
    setEvents((prev) => [...prev, { date: evDate, title, type: evType }]);
    setEvTitle("");
    setEventOpen(false);
  }

  return (
    <>
      <SectionHeader
        title={item.label}
        subtitle={
          readOnly ? `${config.calendar.title} · consultation uniquement` : config.calendar.title
        }
        action={
          readOnly ? undefined : (
            <Button
              type="button"
              size="sm"
              style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
              onClick={() => setEventOpen(true)}
            >
              <Plus className="mr-2 h-4 w-4" /> New event
            </Button>
          )
        }
      />

      <Sheet open={!readOnly && eventOpen} onOpenChange={setEventOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>New event</SheetTitle>
            <SheetDescription>
              Adds to the schedule below for this session (demo until calendar API is live).
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="cal-ev-title" className="text-sm font-medium">
                Title
              </label>
              <Input
                id="cal-ev-title"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="mt-1"
                placeholder="Standup, deadline…"
              />
            </div>
            <div>
              <label htmlFor="cal-ev-date" className="text-sm font-medium">
                Date
              </label>
              <Input
                id="cal-ev-date"
                type="date"
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="cal-ev-type" className="text-sm font-medium">
                Type
              </label>
              <Input
                id="cal-ev-type"
                value={evType}
                onChange={(e) => setEvType(e.target.value)}
                className="mt-1"
                placeholder="Meeting, Deadline, Launch…"
              />
            </div>
          </div>
          <SheetFooter className="mt-6">
            <Button
              type="button"
              className="w-full"
              style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
              onClick={addEvent}
              disabled={!evTitle.trim()}
            >
              Save event
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CalendarWidget title="Schedule" events={sortedEvents} />
        </div>

        <Panel title="All events" subtitle={`${sortedEvents.length} total`}>
          <ul className="space-y-3">
            {sortedEvents.map((e) => (
              <li key={`${e.date}-${e.title}-${e.type}`} className="flex items-start gap-3">
                <div className="flex h-10 w-12 shrink-0 flex-col items-center justify-center rounded-md border border-border bg-muted/30">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    {new Date(e.date).toLocaleDateString(undefined, { month: "short" })}
                  </div>
                  <div className="text-sm font-semibold leading-none">
                    {new Date(e.date).getDate()}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{e.title}</div>
                  <Badge
                    variant="outline"
                    className="mt-1 h-5 border-[var(--sector-primary)]/30 px-1.5 text-[10px]"
                    style={{ color: "var(--sector-primary)" }}
                  >
                    {e.type}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* TEAM — people / clients / students / investors                             */
/* -------------------------------------------------------------------------- */

function TeamSection({
  config,
  item,
  workspaceId,
  workspaceContext,
}: {
  config: SectorConfig;
  item: SidebarItem;
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
}) {
  const { user, tenant } = useAuth();
  const membersAll = config.peopleByView?.[item.key] ?? config.team;
  const [search, setSearch] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [profileMember, setProfileMember] = useState<TeamMember | null>(null);
  const [invEmail, setInvEmail] = useState("");
  const [invName, setInvName] = useState("");
  const [invRole, setInvRole] = useState<WorkspaceRole>("member");
  const [invSubmitting, setInvSubmitting] = useState(false);
  const [invError, setInvError] = useState<string | null>(null);
  const [inviteAcceptUrl, setInviteAcceptUrl] = useState<string | null>(null);
  const [inviteEmailSent, setInviteEmailSent] = useState<boolean | null>(null);

  const canInviteViaApi = Boolean(
    workspaceId &&
    user &&
    (user.role === "Admin" ||
      user.role === "SuperAdmin" ||
      workspaceContext?.access.capabilities.inviteMembers),
  );

  const roleOptions = useMemo(
    () => getInviteRoleOptions(tenant?.sector ?? "education", undefined),
    [tenant?.sector],
  );

  useEffect(() => {
    if (!roleOptions.length) return;
    if (!roleOptions.some((o) => o.value === invRole)) {
      setInvRole(roleOptions[0].value);
    }
  }, [roleOptions, invRole]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return membersAll;
    return membersAll.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.initials.toLowerCase().includes(q),
    );
  }, [membersAll, search]);

  const online = filteredMembers.filter((m) => m.status === "online").length;
  const away = filteredMembers.filter((m) => m.status === "away").length;

  function openInvite() {
    setInvError(null);
    setInviteAcceptUrl(null);
    setInviteEmailSent(null);
    setInviteOpen(true);
  }

  async function submitInvite() {
    if (!workspaceId || !canInviteViaApi) return;
    setInvError(null);
    setInviteAcceptUrl(null);
    setInviteEmailSent(null);
    setInvSubmitting(true);
    try {
      const res = await api.invitations.create({
        email: invEmail.trim(),
        name: invName.trim() || undefined,
        role: "Contributor",
        workspaceAccess: [
          {
            workspaceId,
            workspaceRole: invRole,
            dashboardVisibility: getInviteDashboardVisibility(config.id, invRole),
          },
        ],
      });
      setInviteAcceptUrl(res.invitation.acceptUrl ?? null);
      setInviteEmailSent(res.emailSent === true);
      if (res.emailError && !res.emailSent) {
        setInvError(`Invitation created but email failed: ${res.emailError}`);
      }
      setInvEmail("");
      setInvName("");
    } catch (e) {
      setInvError(e instanceof ApiClientError ? e.message : "Could not send invitation.");
    } finally {
      setInvSubmitting(false);
    }
  }

  return (
    <>
      <SectionHeader
        title={item.label}
        subtitle={`${membersAll.length} ${item.label.toLowerCase()} · ${online} online · ${away} away${search.trim() ? ` · showing ${filteredMembers.length}` : ""}`}
        action={
          <div className="flex gap-2">
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={`Search ${item.label.toLowerCase()}…`}
                className="h-9 w-56 pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Button
              type="button"
              size="sm"
              style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
              onClick={openInvite}
            >
              <UserPlus className="mr-2 h-4 w-4" /> Invite
            </Button>
          </div>
        }
      />

      <Sheet open={inviteOpen} onOpenChange={setInviteOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Invite people</SheetTitle>
            <SheetDescription>
              {canInviteViaApi
                ? "Send an email invitation to join this workspace with a role."
                : "Invitations are managed from your workspace home, or open this dashboard with a workspace selected (?ws=) as an admin."}
            </SheetDescription>
          </SheetHeader>
          {canInviteViaApi ? (
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="team-inv-email" className="text-sm font-medium">
                  Email
                </label>
                <Input
                  id="team-inv-email"
                  type="email"
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  className="mt-1"
                  disabled={invSubmitting}
                  placeholder="colleague@company.com"
                />
              </div>
              <div>
                <label htmlFor="team-inv-name" className="text-sm font-medium">
                  Name (optional)
                </label>
                <Input
                  id="team-inv-name"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  className="mt-1"
                  disabled={invSubmitting}
                  placeholder="Alex Rivera"
                />
              </div>
              <div>
                <label htmlFor="team-inv-role" className="text-sm font-medium">
                  Workspace role
                </label>
                <select
                  id="team-inv-role"
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value as WorkspaceRole)}
                  disabled={invSubmitting}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {roleOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-muted-foreground">
                  {roleOptions.find((o) => o.value === invRole)?.description}
                </p>
              </div>
              {invError ? <p className="text-sm text-destructive">{invError}</p> : null}
              {inviteAcceptUrl ? (
                <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
                  <div className="font-medium text-foreground">Invitation created</div>
                  {inviteEmailSent ? (
                    <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                      Email sent to their inbox with the accept link.
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Share this link if email was not delivered:
                    </p>
                  )}
                  <Input readOnly className="mt-2 font-mono text-xs" value={inviteAcceptUrl} />
                </div>
              ) : null}
              <SheetFooter className="px-0 sm:flex-col sm:space-x-0">
                <Button
                  type="button"
                  className="w-full"
                  style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
                  disabled={invSubmitting || !invEmail.trim()}
                  onClick={() => void submitInvite()}
                >
                  {invSubmitting ? "Sending…" : "Send invite"}
                </Button>
              </SheetFooter>
            </div>
          ) : (
            <div className="mt-6 space-y-4 text-sm text-muted-foreground">
              <p>
                {!user
                  ? "Sign in on the workspace home to send real invitations."
                  : !workspaceId
                    ? "Open this sector dashboard from workspace home, or paste your workspace id after ?ws= in the URL so we know where to invite."
                    : "Only tenant admins can send invitations from here. Contributors can still manage work inside the workspace."}
              </p>
              <Button asChild variant="outline" className="w-full">
                <Link to="/app">Open workspace home</Link>
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Sheet open={profileMember !== null} onOpenChange={(open) => !open && setProfileMember(null)}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{profileMember?.name}</SheetTitle>
            <SheetDescription>{profileMember?.role}</SheetDescription>
          </SheetHeader>
          {profileMember ? (
            <div className="mt-6 space-y-4">
              <div
                className="flex h-16 w-16 items-center justify-center rounded-full text-lg font-semibold"
                style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
              >
                {profileMember.initials}
              </div>
              <div className="text-sm">
                <span className="text-muted-foreground">Status</span>
                <div className="mt-1 font-medium capitalize">{profileMember.status}</div>
              </div>
              <p className="text-xs text-muted-foreground">
                Full directory sync will appear when the people API is connected to this sector
                view.
              </p>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {/* Mobile search */}
        <div className="relative sm:col-span-2 md:hidden">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={`Search ${item.label.toLowerCase()}…`}
            className="h-9 pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {filteredMembers.map((m) => (
          <div
            key={m.name}
            className="group relative overflow-hidden rounded-xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-[var(--sector-primary)]/40 hover:shadow-sm"
          >
            <div
              className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-0 transition-opacity group-hover:opacity-100"
              style={{ background: "var(--sector-glow)" }}
            />
            <div className="relative flex items-center gap-3">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-full text-sm font-semibold"
                style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
              >
                {m.initials}
              </div>
              <div className="min-w-0">
                <div className="truncate font-semibold">{m.name}</div>
                <div className="truncate text-xs text-muted-foreground">{m.role}</div>
              </div>
            </div>
            <div className="relative mt-4 flex items-center justify-between text-xs">
              <span
                className={
                  m.status === "online"
                    ? "inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400"
                    : m.status === "away"
                      ? "inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400"
                      : "inline-flex items-center gap-1.5 text-muted-foreground"
                }
              >
                <span
                  className={
                    "h-2 w-2 rounded-full " +
                    (m.status === "online"
                      ? "bg-emerald-500"
                      : m.status === "away"
                        ? "bg-amber-500"
                        : "bg-muted-foreground/40")
                  }
                />
                {m.status}
              </span>
              <button
                type="button"
                className="text-muted-foreground transition-colors hover:text-[var(--sector-primary)]"
                onClick={() => setProfileMember(m)}
              >
                View profile
              </button>
            </div>
          </div>
        ))}
      </div>
      {filteredMembers.length === 0 ? (
        <Panel className="py-12 text-center text-sm text-muted-foreground">
          {membersAll.length === 0
            ? `No ${item.label.toLowerCase()} in this demo yet.`
            : `No ${item.label.toLowerCase()} match “${search.trim()}”. Try another search.`}
        </Panel>
      ) : null}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* DOCS — documents / blueprints / assets / courses                           */
/* -------------------------------------------------------------------------- */

function DocsSection({
  config,
  item,
  workspaceContext,
}: {
  config: SectorConfig;
  item: SidebarItem;
  workspaceContext?: WorkspaceContext;
}) {
  const readOnly = isLearnerReadOnly(workspaceContext) || !canWrite(workspaceContext, "docsWrite");
  const [docs, setDocs] = useState<DocItem[]>(() => [...config.docs]);
  const [search, setSearch] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [openDoc, setOpenDoc] = useState<DocItem | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newKind, setNewKind] = useState("Document");

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.kind.toLowerCase().includes(q) ||
        d.updatedAt.toLowerCase().includes(q),
    );
  }, [docs, search]);

  function addDoc() {
    const title = newTitle.trim();
    if (!title) return;
    const updatedAt = new Date().toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    setDocs((prev) => [{ title, kind: newKind.trim() || "File", updatedAt }, ...prev]);
    setNewTitle("");
    setUploadOpen(false);
  }

  return (
    <>
      <SectionHeader
        title={item.label}
        subtitle={
          readOnly
            ? `${filteredDocs.length} document(s) · consultation uniquement`
            : `${docs.length} ${item.label.toLowerCase()}${search.trim() ? ` · showing ${filteredDocs.length}` : ""}`
        }
        action={
          <div className="flex gap-2">
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={`Search ${item.label.toLowerCase()}…`}
                className="h-9 w-56 pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {!readOnly ? (
              <Button
                type="button"
                size="sm"
                style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
                onClick={() => setUploadOpen(true)}
              >
                <Upload className="mr-2 h-4 w-4" /> Upload
              </Button>
            ) : null}
          </div>
        }
      />

      <Sheet open={!readOnly && uploadOpen} onOpenChange={setUploadOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Upload document</SheetTitle>
            <SheetDescription>
              Registers a new row in this table for this session (demo until file storage is
              connected).
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="doc-title" className="text-sm font-medium">
                Name
              </label>
              <Input
                id="doc-title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="mt-1"
                placeholder="Q3 roadmap.pdf"
              />
            </div>
            <div>
              <label htmlFor="doc-kind" className="text-sm font-medium">
                Type / kind
              </label>
              <Input
                id="doc-kind"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value)}
                className="mt-1"
                placeholder="PDF, Sheet, Blueprint…"
              />
            </div>
          </div>
          <SheetFooter className="mt-6">
            <Button
              type="button"
              className="w-full"
              style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
              onClick={addDoc}
              disabled={!newTitle.trim()}
            >
              Add to list
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={openDoc !== null} onOpenChange={(open) => !open && setOpenDoc(null)}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{openDoc?.title}</SheetTitle>
            <SheetDescription>
              {openDoc?.kind} · Updated {openDoc?.updatedAt}
            </SheetDescription>
          </SheetHeader>
          <p className="mt-6 text-sm text-muted-foreground">
            Preview and versioning will open here when document links are wired to storage.
          </p>
        </SheetContent>
      </Sheet>

      <div className="relative md:hidden">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder={`Search ${item.label.toLowerCase()}…`}
          className="h-9 pl-8"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Type</th>
                <th className="py-2 pr-4 font-medium">Updated</th>
                <th className="py-2 pr-4 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {filteredDocs.map((d) => (
                <tr
                  key={`${d.title}-${d.updatedAt}`}
                  className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                >
                  <td className="py-3 pr-4">
                    <div className="font-medium">{d.title}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <Badge variant="outline" className="text-[10px]">
                      {d.kind}
                    </Badge>
                  </td>
                  <td className="py-3 pr-4 text-muted-foreground">{d.updatedAt}</td>
                  <td className="py-3 pr-4 text-right">
                    <button
                      type="button"
                      className="text-xs text-muted-foreground transition-colors hover:text-[var(--sector-primary)]"
                      onClick={() => setOpenDoc(d)}
                    >
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredDocs.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {docs.length === 0
              ? readOnly
                ? `Aucun ${item.label.toLowerCase()} publié pour le moment.`
                : `No ${item.label.toLowerCase()} yet. Use Upload to add one.`
              : `No results for “${search.trim()}”.`}
          </p>
        ) : null}
      </Panel>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* GRADES — student notes (education, read-only)                              */
/* -------------------------------------------------------------------------- */

function GradesSection({ config, item }: { config: SectorConfig; item: SidebarItem }) {
  const grades = useMemo(() => config.grades ?? [], [config.grades]);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return grades;
    return grades.filter(
      (g) =>
        g.subject.toLowerCase().includes(q) ||
        g.title.toLowerCase().includes(q) ||
        g.grade.includes(q) ||
        (g.comment?.toLowerCase().includes(q) ?? false),
    );
  }, [grades, search]);

  return (
    <>
      <SectionHeader
        title={item.label}
        subtitle={`${filtered.length} note(s) · consultation uniquement`}
        action={
          <div className="relative hidden md:block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher une note…"
              className="h-9 w-56 pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        }
      />

      <div className="relative md:hidden">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Rechercher une note…"
          className="h-9 pl-8"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Matière</th>
                <th className="py-2 pr-4 font-medium">Évaluation</th>
                <th className="py-2 pr-4 font-medium">Note</th>
                <th className="py-2 pr-4 font-medium">Commentaire</th>
                <th className="py-2 pr-4 font-medium">Mis à jour</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((g) => (
                <tr
                  key={`${g.subject}-${g.title}-${g.updatedAt}`}
                  className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                >
                  <td className="py-3 pr-4 font-medium">{g.subject}</td>
                  <td className="py-3 pr-4">{g.title}</td>
                  <td className="py-3 pr-4">
                    <Badge
                      variant="outline"
                      className="text-[10px] font-semibold"
                      style={{
                        borderColor: "var(--sector-primary)",
                        color: "var(--sector-primary)",
                      }}
                    >
                      {g.grade} / {g.maxGrade}
                    </Badge>
                  </td>
                  <td className="py-3 pr-4 text-muted-foreground">{g.comment ?? "—"}</td>
                  <td className="py-3 pr-4 text-muted-foreground whitespace-nowrap">
                    {g.updatedAt}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {grades.length === 0
              ? "Aucune note publiée pour le moment."
              : `Aucun résultat pour « ${search.trim()} ».`}
          </p>
        ) : null}
      </Panel>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* COMMENTS — teacher feedback (education, read-only)                         */
/* -------------------------------------------------------------------------- */

function CommentsSection({ config, item }: { config: SectorConfig; item: SidebarItem }) {
  const comments = useMemo(() => config.studentComments ?? [], [config.studentComments]);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return comments;
    return comments.filter(
      (c) =>
        c.from.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.text.toLowerCase().includes(q),
    );
  }, [comments, search]);

  return (
    <>
      <SectionHeader
        title={item.label}
        subtitle={`${filtered.length} commentaire(s) · consultation uniquement`}
        action={
          <div className="relative hidden md:block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher…"
              className="h-9 w-56 pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        }
      />

      <div className="relative md:hidden">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Rechercher…"
          className="h-9 pl-8"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="space-y-3">
        {filtered.map((c) => (
          <Panel key={`${c.from}-${c.when}-${c.subject}`} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">{c.from}</p>
                <p className="text-xs text-muted-foreground">
                  {c.subject} · {c.when}
                </p>
              </div>
              <Badge variant="outline" className="text-[10px]">
                Lecture seule
              </Badge>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-foreground">{c.text}</p>
          </Panel>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Panel className="py-12 text-center text-sm text-muted-foreground">
          {comments.length === 0
            ? "Aucun commentaire pour le moment."
            : `Aucun résultat pour « ${search.trim()} ».`}
        </Panel>
      ) : null}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* ANALYTICS — chart + stats + activity                                       */
/* -------------------------------------------------------------------------- */

function AnalyticsSection({ config, item }: { config: SectorConfig; item: SidebarItem }) {
  return (
    <>
      <SectionHeader title={item.label} subtitle={config.chart.subtitle} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {config.stats.map((s) => (
          <StatCard key={s.id} stat={s} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <AnalyticsChart
          title={config.chart.title}
          subtitle={config.chart.subtitle}
          data={config.chart.data}
          primaryLabel={config.chart.primaryLabel}
          secondaryLabel={config.chart.secondaryLabel}
        />
        <ActivityFeed items={config.activity} />
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* ACTIVITY (announcements, etc.)                                             */
/* -------------------------------------------------------------------------- */

function ActivitySection({
  config,
  item,
  workspaceContext,
}: {
  config: SectorConfig;
  item: SidebarItem;
  workspaceContext?: WorkspaceContext;
}) {
  const readOnly = isLearnerReadOnly(workspaceContext);
  const { user } = useAuth();
  const [items, setItems] = useState<ActivityItem[]>(() => [...config.activity]);
  const [postOpen, setPostOpen] = useState(false);
  const [postBody, setPostBody] = useState("");

  function postUpdate() {
    const what = postBody.trim();
    if (!what) return;
    const who = user?.name ?? "You";
    const when = new Date().toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
    setItems((prev) => [{ who, what, when }, ...prev]);
    setPostBody("");
    setPostOpen(false);
  }

  return (
    <>
      <SectionHeader
        title={item.label}
        subtitle={
          readOnly
            ? "Annonces et activité récente · consultation uniquement"
            : "Workspace announcements & recent activity"
        }
        action={
          readOnly ? undefined : (
            <Button
              type="button"
              size="sm"
              style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
              onClick={() => setPostOpen(true)}
            >
              <Plus className="mr-2 h-4 w-4" /> Post update
            </Button>
          )
        }
      />

      <Sheet open={!readOnly && postOpen} onOpenChange={setPostOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Post update</SheetTitle>
            <SheetDescription>
              Adds an entry at the top of the feed for this session (demo until announcements API is
              live).
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            <label htmlFor="activity-post" className="text-sm font-medium">
              Message
            </label>
            <textarea
              id="activity-post"
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              rows={5}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="Shipped the new onboarding flow…"
            />
          </div>
          <SheetFooter className="mt-6">
            <Button
              type="button"
              className="w-full"
              style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
              onClick={postUpdate}
              disabled={!postBody.trim()}
            >
              Publish
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ActivityFeed items={items} />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* SETTINGS — footer shortcut (not in sector sidebar list)                    */
/* -------------------------------------------------------------------------- */

function SettingsSection({ config }: { config: SectorConfig }) {
  return (
    <>
      <SectionHeader title="Settings" subtitle={`${config.name} workspace preferences`} />
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Workspace" subtitle="Sector-specific defaults">
          <p className="text-sm text-muted-foreground">
            You are using the <span className="font-medium text-foreground">{config.name}</span>{" "}
            template. Notifications, integrations, and data export will connect here once the admin
            module is wired.
          </p>
        </Panel>
        <Panel title="Navigation" subtitle="Quick links">
          <ul className="space-y-2 text-sm">
            <li>
              <Link
                to="/app"
                className="text-[var(--sector-primary)] underline-offset-4 hover:underline"
              >
                Workspace home & invites
              </Link>
            </li>
            <li>
              <Link
                to="/"
                className="text-muted-foreground underline-offset-4 hover:underline hover:text-foreground"
              >
                SDW marketing site
              </Link>
            </li>
          </ul>
        </Panel>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* PLACEHOLDER — for keys without a dedicated view yet                        */
/* -------------------------------------------------------------------------- */

function PlaceholderSection({ item }: { item: SidebarItem }) {
  return (
    <SectorPlaceholder
      title={`${item.label} module`}
      icon={item.icon}
      description="This module is part of the sector workspace and will ship with full functionality once the backend module is connected."
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Not-in-sidebar fallback (URL with bad ?view= value)                        */
/* -------------------------------------------------------------------------- */

function UnknownViewSection({ viewKey }: { viewKey: string }) {
  return (
    <Panel className="py-16">
      <div className="flex flex-col items-center justify-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Inbox className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Unknown view</h3>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          The view <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{viewKey}</code> isn't
          part of this sector's sidebar.
        </p>
      </div>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Dispatcher                                                                 */
/* -------------------------------------------------------------------------- */

export function DashboardSection({
  config,
  viewKey,
  workspaceId,
  workspaceContext,
  groupId,
  projectId,
  conversationId,
  previewRole,
  navRole,
}: {
  config: SectorConfig;
  viewKey: string;
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  groupId?: string;
  projectId?: string;
  conversationId?: string;
  previewRole?: import("@/lib/api").WorkspaceRole;
  navRole?: import("@/lib/api").WorkspaceRole | "tenant-admin";
}) {
  if (viewKey === "settings") {
    return <SettingsSection config={config} />;
  }

  if (config.id === "startup") {
    return (
      <StartupSection
        config={config}
        viewKey={viewKey}
        workspaceId={workspaceId}
        workspaceContext={workspaceContext}
        projectId={projectId}
        conversationId={conversationId}
        previewRole={previewRole}
      />
    );
  }

  if (config.id === "hr") {
    return (
      <HRSection
        config={config}
        viewKey={viewKey}
        workspaceId={workspaceId}
        workspaceContext={workspaceContext}
        previewRole={previewRole}
        navRole={navRole}
      />
    );
  }

  if (config.id === "custom") {
    const sector = config.id;
    switch (viewKey) {
      case "overview":
        return (
          <CustomHome
            workspaceId={workspaceId}
            sector={sector}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "roadmap":
        return workspaceId ? (
          <WorkspaceRoadmap
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            projectId={projectId}
          />
        ) : null;
      case "projects":
        return (
          <CustomProjects
            workspaceId={workspaceId}
            sector={sector}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "board":
        return (
          <CustomKanban
            workspaceId={workspaceId}
            sector={sector}
            projectId={projectId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "tasks":
        return (
          <CustomTasks
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "my-tasks":
        return (
          <CustomTasks
            workspaceId={workspaceId}
            mode="my-tasks"
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "calendar":
        return (
          <CustomCalendar
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "my-calendar":
        return (
          <CustomCalendar
            workspaceId={workspaceId}
            personalOnly
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "daily-log":
        return (
          <CustomDailyLog
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "team-activity":
        return (
          <CustomTeamActivity
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "member-calendars":
        return (
          <CustomMemberCalendars
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "approvals":
        return (
          <CustomApprovals
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "resources":
        return (
          <CustomResources
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "project-detail":
        return (
          <CustomProjectDetail
            workspaceId={workspaceId}
            projectId={projectId}
            sector={sector}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "team":
        return (
          <CustomTeam
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "documents":
        return (
          <CustomDocuments
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "analytics":
        return (
          <CustomAnalytics
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "notifications":
        return (
          <CustomNotifications
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "widgets":
        return (
          <CustomWidgets
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
            previewRole={previewRole}
          />
        );
      case "messages":
        return (
          <MessagingSection
            config={config}
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
          />
        );
      default:
        break;
    }
  }

  const isStudentEducation =
    config.id === "education" && workspaceContext?.workspaceRole === "student";

  const isParentEducation =
    config.id === "education" && workspaceContext?.workspaceRole === "viewer";

  const isAdminEducation =
    config.id === "education" &&
    (workspaceContext?.workspaceRole === "owner" ||
      workspaceContext?.workspaceRole === "admin" ||
      workspaceContext?.workspaceRole === "manager" ||
      navRole === "tenant-admin");

  const isTeacherEducation =
    config.id === "education" && workspaceContext?.workspaceRole === "teacher";

  if (isAdminEducation) {
    const sector = config.id;
    switch (viewKey) {
      case "overview":
        return (
          <AdminHome
            workspaceId={workspaceId}
            sector={sector}
            isDepartmentHead={workspaceContext?.workspaceRole === "manager"}
          />
        );
      case "grades-groups":
        return <AdminGradesGroups workspaceId={workspaceId} sector={sector} />;
      case "group-dashboard":
        return (
          <AdminGroupDashboard
            workspaceId={workspaceId}
            groupId={groupId}
            sector={sector}
            hideAssignments={workspaceContext?.workspaceRole === "manager"}
          />
        );
      case "students":
        return <AdminStudents workspaceId={workspaceId} canManagePeople={isAdminEducation} />;
      case "professors":
        return <AdminProfessors workspaceId={workspaceId} canManagePeople={isAdminEducation} />;
      case "parents":
        if (workspaceContext?.workspaceRole !== "manager") {
          return <AdminHome workspaceId={workspaceId} sector={sector} isDepartmentHead={false} />;
        }
        return <AdminParents workspaceId={workspaceId} />;
      case "attendance":
        return <AdminAttendanceGrades workspaceId={workspaceId} />;
      case "exams":
        return <AdminExamsByGroup workspaceId={workspaceId} />;
      case "grades":
        return <AdminGradeValidation workspaceId={workspaceId} />;
      case "grade-validation":
        return <AdminGradeValidation workspaceId={workspaceId} />;
      case "requests":
        return <AdminRequests workspaceId={workspaceId} />;
      case "assignments":
        if (workspaceContext?.workspaceRole === "manager") {
          return <AdminHome workspaceId={workspaceId} sector={sector} isDepartmentHead />;
        }
        break;
      case "calendar":
        return (
          <AdminTimetableHub workspaceId={workspaceId} sector={sector} initialGroupId={groupId} />
        );
      case "teacher-timetable":
        if (workspaceContext?.workspaceRole !== "manager") {
          return (
            <AdminTimetableHub workspaceId={workspaceId} sector={sector} initialGroupId={groupId} />
          );
        }
        return <AdminTeacherTimetableEditor workspaceId={workspaceId} />;
      case "announcements":
        return <AdminAnnouncements workspaceId={workspaceId} />;
      case "analytics":
        return <AdminAnalytics workspaceId={workspaceId} />;
      case "documents":
        return <TeacherDocuments workspaceId={workspaceId} isAdminEducation />;
      case "messages":
        if (workspaceContext?.workspaceRole === "manager") {
          return <AdminHome workspaceId={workspaceId} sector={sector} isDepartmentHead />;
        }
        return (
          <MessagingSection
            config={config}
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
          />
        );
      default:
        break;
    }
  }

  if (isParentEducation) {
    const sector = config.id;
    switch (viewKey) {
      case "overview":
        return <ParentHome workspaceId={workspaceId} sector={sector} />;
      case "calendar":
        return <ParentTimetable workspaceId={workspaceId} />;
      case "assignments":
        return <ParentAssignments workspaceId={workspaceId} />;
      case "exams":
        return <ParentExams workspaceId={workspaceId} />;
      case "grades":
        return <ParentGrades workspaceId={workspaceId} />;
      case "attendance":
        return <ParentAttendance workspaceId={workspaceId} />;
      case "announcements":
        return <ParentAnnouncements workspaceId={workspaceId} />;
      case "notifications":
        return <ParentNotifications workspaceId={workspaceId} sector={sector} />;
      case "messages":
        return <ParentPrivateMessages workspaceId={workspaceId} />;
      default:
        break;
    }
  }

  if (isTeacherEducation) {
    const sector = config.id;
    switch (viewKey) {
      case "overview":
        return <TeacherHome workspaceId={workspaceId} sector={sector} />;
      case "timetable":
      case "calendar":
        return <TeacherCalendar workspaceId={workspaceId} />;
      case "assignments":
        return <TeacherAssignments workspaceId={workspaceId} />;
      case "exams":
      case "grades":
        return <TeacherExamsGrades workspaceId={workspaceId} />;
      case "students":
        return <TeacherStudents workspaceId={workspaceId} />;
      case "attendance":
        return <TeacherAttendance workspaceId={workspaceId} />;
      case "requests":
        return <EducationRequestsPanel workspaceId={workspaceId} role="teacher" />;
      case "announcements":
        return <TeacherAnnouncements workspaceId={workspaceId} />;
      case "documents":
        return <TeacherDocuments workspaceId={workspaceId} />;
      case "messages":
        return <TeacherPrivateMessages workspaceId={workspaceId} />;
      default:
        break;
    }
  }

  if (isStudentEducation) {
    const sector = config.id;
    switch (viewKey) {
      case "overview":
        return <StudentHome workspaceId={workspaceId} sector={sector} />;
      case "timetable":
      case "calendar":
        return <StudentCalendar workspaceId={workspaceId} sector={sector} />;
      case "announcements":
        return <StudentAnnouncements workspaceId={workspaceId} />;
      case "assignments":
        return <StudentAssignments workspaceId={workspaceId} />;
      case "exams":
        return <StudentExams workspaceId={workspaceId} />;
      case "grades":
        return <StudentGrades workspaceId={workspaceId} />;
      case "attendance":
        return <StudentAttendance workspaceId={workspaceId} />;
      case "documents":
        return <StudentDocuments workspaceId={workspaceId} />;
      case "requests":
        return <EducationRequestsPanel workspaceId={workspaceId} role="student" />;
      case "notifications":
        return <StudentNotifications workspaceId={workspaceId} sector={sector} />;
      case "messages":
        return (
          <StudentMessages
            config={config}
            workspaceId={workspaceId}
            workspaceContext={workspaceContext}
          />
        );
      default:
        break;
    }
  }

  // Look up the sidebar item for this view key — gives us the label + icon.
  const item = config.sidebar.find((s) => s.key === viewKey);

  // URL has a bogus ?view= that doesn't exist in this sector's sidebar.
  if (!item) {
    return <UnknownViewSection viewKey={viewKey} />;
  }

  const kind = getSectionKind(viewKey);

  switch (kind) {
    case "overview":
      return <OverviewSection config={config} workspaceContext={workspaceContext} />;
    case "board":
      return <BoardSection config={config} item={item} workspaceContext={workspaceContext} />;
    case "calendar":
      return <CalendarSection config={config} item={item} workspaceContext={workspaceContext} />;
    case "team":
      return (
        <TeamSection
          config={config}
          item={item}
          workspaceId={workspaceId}
          workspaceContext={workspaceContext}
        />
      );
    case "docs":
      return <DocsSection config={config} item={item} workspaceContext={workspaceContext} />;
    case "grades":
      return <GradesSection config={config} item={item} />;
    case "comments":
      return <CommentsSection config={config} item={item} />;
    case "messages":
      return (
        <MessagingSection
          config={config}
          workspaceId={workspaceId}
          workspaceContext={workspaceContext}
        />
      );
    case "analytics":
      return <AnalyticsSection config={config} item={item} />;
    case "activity":
      return <ActivitySection config={config} item={item} workspaceContext={workspaceContext} />;
    case "placeholder":
    default:
      return <PlaceholderSection item={item} />;
  }
}
