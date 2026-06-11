import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { api, ApiClientError } from "@/lib/api";

export type WorkspaceSearchResult = {
  kind: string;
  id: string;
  title: string;
  subtitle?: string;
  href: string;
};

export function WorkspaceSearch({
  workspaceId,
  sector,
  className,
}: {
  workspaceId: string;
  sector: string;
  className?: string;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WorkspaceSearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const t = window.setTimeout(async () => {
      setLoading(true);
      try {
        const { results: rows } = await api.workspaces.search(workspaceId, query.trim());
        setResults(rows);
        setOpen(true);
      } catch (e) {
        if (!(e instanceof ApiClientError)) setResults([]);
      } finally {
        setLoading(false);
      }
    }, 280);
    return () => window.clearTimeout(t);
  }, [query, workspaceId]);

  useEffect(() => {
    function onDocClick(ev: MouseEvent) {
      if (!wrapRef.current?.contains(ev.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  function pick(row: WorkspaceSearchResult) {
    setOpen(false);
    setQuery("");
    navigate({
      to: "/dashboard/$sector",
      params: { sector },
      search: { ws: workspaceId, view: row.href },
    });
  }

  return (
    <div ref={wrapRef} className={`relative ${className ?? ""}`}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        placeholder="Search employees, payroll, jobs…"
        className="h-9 pl-8"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        aria-label="Workspace search"
      />
      {open && query.trim().length >= 2 ? (
        <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-md">
          {loading ? (
            <p className="px-3 py-2 text-sm text-muted-foreground">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2 text-sm text-muted-foreground">No results</p>
          ) : (
            <ul className="max-h-64 overflow-y-auto py-1">
              {results.map((r) => (
                <li key={`${r.kind}-${r.id}`}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
                    onClick={() => pick(r)}
                  >
                    <span className="font-medium">{r.title}</span>
                    {r.subtitle ? (
                      <span className="ml-2 text-muted-foreground">{r.subtitle}</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
