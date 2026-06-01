import { useState } from "react";
import { FolderOpen, Image, Search, Tag } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/dashboard/widgets";
import type { GraphicDesignerHub } from "@/lib/api";

const CATEGORIES = [
  "all",
  "branding",
  "social_media",
  "advertisements",
  "flyers",
  "campaign",
  "general",
];

export function GdAssets({ hub }: { hub: GraphicDesignerHub }) {
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("all");

  const assets = hub.assets.filter((a) => {
    if (cat !== "all" && (a as { category?: string }).category !== cat) return false;
    if (search && !a.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const folders = [...new Set(assets.map((a) => (a as { folder?: string }).folder || "General"))];

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="text-2xl font-semibold">Assets Library</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Logos, templates, campaign visuals — organized & searchable.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
              cat === c
                ? "bg-[var(--sector-primary)] text-white"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {c.replace("_", " ")}
          </button>
        ))}
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search assets…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {folders.map((folder) => {
        const inFolder = assets.filter(
          (a) => ((a as { folder?: string }).folder || "General") === folder,
        );
        if (!inFolder.length) return null;
        return (
          <Panel key={folder} title={folder} subtitle={`${inFolder.length} files`}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {inFolder.map((a) => (
                <div
                  key={a.id}
                  className="group rounded-xl border border-border bg-card overflow-hidden hover:shadow-md transition-shadow"
                >
                  <div className="aspect-video bg-gradient-to-br from-[var(--sector-primary)]/10 to-muted flex items-center justify-center">
                    <Image className="h-8 w-8 text-[var(--sector-primary)]/60" />
                  </div>
                  <div className="p-3">
                    <p className="font-medium text-sm truncate">{a.name}</p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      <Badge variant="secondary" className="text-[10px]">
                        {a.kind}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        v{a.version}
                      </Badge>
                      {(a as { category?: string }).category && (
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {(a as { category?: string }).category?.replace("_", " ")}
                        </Badge>
                      )}
                    </div>
                    {(a as { tags?: string[] }).tags?.length ? (
                      <p className="text-[10px] text-muted-foreground mt-2 flex items-center gap-1">
                        <Tag className="h-3 w-3" />
                        {(a as { tags?: string[] }).tags?.join(", ")}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        );
      })}

      {!assets.length && (
        <div className="text-center py-16 text-muted-foreground">
          <FolderOpen className="h-12 w-12 mx-auto opacity-40" />
          <p className="mt-3 text-sm">No assets match your filters.</p>
        </div>
      )}
    </div>
  );
}
