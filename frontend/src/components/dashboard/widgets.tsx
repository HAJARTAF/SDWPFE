import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Circle } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  ActivityItem,
  CalendarEvent,
  ChartPoint,
  DocItem,
  KanbanCol,
  StatWidget,
  TeamMember,
} from "@/modules/sectors/types";

/* -------------------------------------------------------------------------- */
/* Card primitive — sector-themed                                              */
/* -------------------------------------------------------------------------- */
export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-sm",
        className,
      )}
    >
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h3 className="text-sm font-semibold tracking-tight">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Stat cards                                                                  */
/* -------------------------------------------------------------------------- */
export function StatCard({ stat }: { stat: StatWidget }) {
  const Icon = stat.icon;
  const showTrend = typeof stat.trend === "number" && Number.isFinite(stat.trend);
  const positive = showTrend && stat.trend! >= 0;
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-card p-5 transition-all hover:border-[var(--sector-primary)]/40 hover:shadow-sm">
      <div
        className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-0 transition-opacity group-hover:opacity-100"
        style={{ background: "var(--sector-glow)" }}
      />
      <div className="flex items-start justify-between">
        <div
          className="flex h-9 w-9 items-center justify-center rounded-lg"
          style={{
            background: "var(--sector-glow)",
            color: "var(--sector-primary)",
          }}
        >
          <Icon className="h-4 w-4" />
        </div>
        {showTrend ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium",
              positive
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-rose-500/10 text-rose-600 dark:text-rose-400",
            )}
          >
            {positive ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : (
              <ArrowDownRight className="h-3 w-3" />
            )}
            {Math.abs(stat.trend!)}%
          </span>
        ) : null}
      </div>
      <div className="mt-4">
        <div className="text-2xl font-semibold tracking-tight">{stat.value}</div>
        <div className="mt-1 text-sm text-muted-foreground">{stat.label}</div>
        <div className="mt-0.5 text-xs text-muted-foreground/70">{stat.hint}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Analytics chart                                                             */
/* -------------------------------------------------------------------------- */
export function AnalyticsChart({
  title,
  subtitle,
  data,
  primaryLabel,
  secondaryLabel,
}: {
  title: string;
  subtitle: string;
  data: ChartPoint[];
  primaryLabel: string;
  secondaryLabel?: string;
}) {
  const hasSecondary = data.some((d) => d.secondary !== undefined);

  return (
    <Panel title={title} subtitle={subtitle} className="lg:col-span-2">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {hasSecondary ? (
            <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="hsl(var(--border))"
                opacity={0.3}
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Bar
                dataKey="secondary"
                name={secondaryLabel ?? "Secondary"}
                fill="var(--sector-primary)"
                opacity={0.25}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="value"
                name={primaryLabel}
                fill="var(--sector-primary)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          ) : (
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="sectorFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--sector-primary)" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="var(--sector-primary)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="hsl(var(--border))"
                opacity={0.3}
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                name={primaryLabel}
                stroke="var(--sector-primary)"
                strokeWidth={2}
                fill="url(#sectorFill)"
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Calendar widget                                                             */
/* -------------------------------------------------------------------------- */
export function CalendarWidget({ title, events }: { title: string; events: CalendarEvent[] }) {
  // Hydrate the date on the client to avoid SSR mismatch around midnight.
  const [today, setToday] = useState<Date | undefined>(undefined);
  const [selected, setSelected] = useState<Date | undefined>(undefined);

  useEffect(() => {
    const d = new Date();
    setToday(d);
    setSelected(d);
  }, []);

  const eventDates = useMemo(() => events.map((e) => new Date(e.date)), [events]);

  const upcoming = useMemo(() => {
    return [...events].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  }, [events]);

  return (
    <Panel title={title} subtitle="Click a date to view events">
      <div className="space-y-4">
        <div className="flex justify-center">
          {today ? (
            <Calendar
              mode="single"
              selected={selected}
              onSelect={setSelected}
              modifiers={{ event: eventDates }}
              modifiersClassNames={{
                event:
                  "relative font-semibold after:absolute after:bottom-1 after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-[var(--sector-primary)]",
              }}
              className="pointer-events-auto rounded-md border border-border p-2"
            />
          ) : (
            <div className="h-[280px] w-full animate-pulse rounded-md bg-muted/50" />
          )}
        </div>

        <div>
          <div className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Upcoming
          </div>
          <ul className="space-y-2">
            {upcoming.map((e) => (
              <li key={`${e.date}-${e.title}`} className="flex items-center gap-3 text-sm">
                <div className="flex h-9 w-12 flex-col items-center justify-center rounded-md border border-border bg-muted/30">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    {new Date(e.date).toLocaleDateString(undefined, { month: "short" })}
                  </div>
                  <div className="text-sm font-semibold leading-none">
                    {new Date(e.date).getDate()}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{e.title}</div>
                  <div className="text-xs text-muted-foreground">{e.type}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Kanban preview                                                              */
/* -------------------------------------------------------------------------- */
export function KanbanPreview({ title, columns }: { title: string; columns: KanbanCol[] }) {
  return (
    <Panel title={title} subtitle="Quick look — full board in Tasks" className="lg:col-span-2">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {columns.map((col) => (
          <div key={col.id} className="rounded-lg border border-border bg-muted/20 p-3">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {col.title}
              </h4>
              <Badge variant="secondary" className="h-5 px-2 text-[10px]">
                {col.cards.length}
              </Badge>
            </div>
            <div className="space-y-2">
              {col.cards.length === 0 ? (
                <div className="rounded-md border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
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
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Team                                                                         */
/* -------------------------------------------------------------------------- */
export function TeamWidget({ members }: { members: TeamMember[] }) {
  return (
    <Panel title="Team" subtitle={`${members.length} members`}>
      <ul className="space-y-3">
        {members.map((m) => (
          <li key={m.name} className="flex items-center gap-3">
            <div className="relative">
              <Avatar className="h-9 w-9">
                <AvatarFallback
                  className="text-xs font-semibold"
                  style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
                >
                  {m.initials}
                </AvatarFallback>
              </Avatar>
              <span
                className={cn(
                  "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card",
                  m.status === "online" && "bg-emerald-500",
                  m.status === "away" && "bg-amber-500",
                  m.status === "offline" && "bg-muted-foreground/40",
                )}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{m.name}</div>
              <div className="truncate text-xs text-muted-foreground">{m.role}</div>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Documents                                                                    */
/* -------------------------------------------------------------------------- */
export function DocumentsWidget({ docs }: { docs: DocItem[] }) {
  return (
    <Panel title="Recent documents" subtitle={`${docs.length} files`}>
      <ul className="space-y-2">
        {docs.map((d) => (
          <li
            key={d.title}
            className="flex items-center justify-between gap-3 rounded-md p-2 -mx-2 transition-colors hover:bg-muted/50"
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{d.title}</div>
              <div className="text-xs text-muted-foreground">
                {d.kind} · updated {d.updatedAt}
              </div>
            </div>
            <Badge variant="outline" className="shrink-0 text-[10px]">
              {d.kind}
            </Badge>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Activity feed                                                                */
/* -------------------------------------------------------------------------- */
export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  return (
    <Panel title="Activity" subtitle="Latest workspace events">
      <ScrollArea className="h-64 -mr-3 pr-3">
        <ol className="relative space-y-4 border-l border-border pl-4">
          {items.map((it, i) => (
            <li key={i} className="relative">
              <span
                className="absolute -left-[21px] top-1 flex h-3 w-3 items-center justify-center rounded-full border-2 border-card"
                style={{ background: "var(--sector-primary)" }}
              >
                <Circle className="h-1 w-1 fill-current opacity-0" />
              </span>
              <div className="text-sm">
                <span className="font-medium">{it.who}</span>{" "}
                <span className="text-muted-foreground">{it.what}</span>
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground/80">{it.when} ago</div>
            </li>
          ))}
        </ol>
      </ScrollArea>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Skeleton — used while data is loading (future: real DB)                     */
/* -------------------------------------------------------------------------- */
export function StatCardSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-start justify-between">
        <div className="h-9 w-9 animate-pulse rounded-lg bg-muted" />
        <div className="h-5 w-12 animate-pulse rounded-full bg-muted" />
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-7 w-16 animate-pulse rounded bg-muted" />
        <div className="h-4 w-24 animate-pulse rounded bg-muted" />
        <div className="h-3 w-20 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
