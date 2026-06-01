import { AlertCircle, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function TeacherEducationBanner({ variant }: { variant: "offline" | "empty" }) {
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
          {isOffline ? "Could not load teaching data" : "No class data yet"}
        </p>
        <p className="mt-1 text-sm opacity-90">
          {isOffline
            ? "Connect to your class workspace. Schedules come from administration; your assignments and grades sync to students and parents."
            : "Once administration publishes the timetable and you add assignments, your teaching hub will populate automatically."}
        </p>
      </div>
    </div>
  );
}
