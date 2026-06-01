import { AlertCircle, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function StudentEducationBanner({ variant }: { variant: "offline" | "empty" }) {
  const isOffline = variant === "offline";

  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border p-4",
        isOffline
          ? "border-destructive/40 bg-destructive/5 text-destructive"
          : "border-border bg-muted/40",
      )}
    >
      {isOffline ? (
        <WifiOff className="mt-0.5 h-5 w-5 shrink-0" />
      ) : (
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sector-primary)]" />
      )}
      <div>
        <p className="font-medium">
          {isOffline ? "Could not load your academic data" : "No academic content yet"}
        </p>
        <p className="mt-1 text-sm opacity-90">
          {isOffline
            ? "Sign in and select your class workspace. Data is provided by administration and your professors — nothing is shown until the server responds."
            : "Your timetable, assignments, grades, and documents will appear here once administration and professors publish them for your class."}
        </p>
      </div>
    </div>
  );
}
