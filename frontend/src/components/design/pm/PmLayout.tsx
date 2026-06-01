import type { ReactNode } from "react";

export function PmHero({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-8">
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{ background: "linear-gradient(135deg, var(--sector-glow), transparent 55%)" }}
      />
      <div className="relative">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Project Manager
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}

export function PmLoading() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-32 rounded-2xl bg-muted" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-muted" />
        ))}
      </div>
    </div>
  );
}

export function PmStatGrid({
  items,
}: {
  items: Array<{ label: string; value: string; hint: string }>;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((s) => (
        <div
          key={s.label}
          className="rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md"
        >
          <p className="text-2xl font-semibold">{s.value}</p>
          <p className="text-sm font-medium">{s.label}</p>
          <p className="text-xs text-muted-foreground">{s.hint}</p>
        </div>
      ))}
    </div>
  );
}

export function PmOfflineBanner() {
  return (
    <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-900 dark:text-amber-100">
      Unable to reach the server. Showing the last known state or empty data.
    </p>
  );
}

export function PmPage({ children }: { children: ReactNode }) {
  return <div className="space-y-6 animate-in fade-in duration-300">{children}</div>;
}
