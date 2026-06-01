import { Panel } from "@/components/dashboard/widgets";
import { cn } from "@/lib/utils";

export function StartupPageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <div>
      {eyebrow ? (
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">{title}</h1>
      {description ? (
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

export function StartupEmpty({ message }: { message: string }) {
  return (
    <Panel>
      <p className="text-sm text-muted-foreground">{message}</p>
    </Panel>
  );
}

export function StartupLoading() {
  return <p className="text-sm text-muted-foreground">Loading…</p>;
}

export function StartupStatCard({
  label,
  value,
  accent,
  hint,
}: {
  label: string;
  value: string | number;
  accent?: boolean;
  hint?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-4",
        accent && "border-[var(--sector-primary)]/40",
      )}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function PresenceDot({ status, active }: { status?: string; active?: boolean }) {
  const online = status === "online" && active !== false;
  return (
    <span
      className={cn(
        "inline-block h-2 w-2 rounded-full",
        online ? "bg-emerald-500" : "bg-muted-foreground/50",
      )}
      title={online ? "Online" : "Offline"}
    />
  );
}
