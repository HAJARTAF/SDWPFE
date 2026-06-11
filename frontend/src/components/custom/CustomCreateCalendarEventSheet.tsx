import { useEffect, useState } from "react";
import { format, endOfDay, startOfDay } from "date-fns";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiClientError } from "@/lib/api";
import type { CustomProject } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

const EVENT_TYPES = [
  { value: "meeting", label: "Meeting" },
  { value: "task", label: "Task" },
  { value: "deadline", label: "Deadline" },
  { value: "reminder", label: "Reminder" },
  { value: "milestone", label: "Milestone" },
  { value: "progress-update", label: "Progress update" },
  { value: "delivery", label: "Delivery" },
  { value: "review", label: "Review" },
  { value: "note", label: "Note" },
  { value: "blocker", label: "Blocker" },
] as const;

const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
const STATUSES = [
  { value: "planned", label: "Planned" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "blocked", label: "Blocked" },
] as const;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  /** Selected day from the calendar picker */
  defaultDate: Date;
  projects: CustomProject[];
  /** When true, event is scoped to the current user (My calendar) */
  personalScope: boolean;
  queryKeysToInvalidate?: unknown[][];
};

function toLocalIso(dateStr: string, timeStr: string) {
  const d = new Date(`${dateStr}T${timeStr}:00`);
  return d.toISOString();
}

export function CustomCreateCalendarEventSheet({
  open,
  onOpenChange,
  workspaceId,
  defaultDate,
  projects,
  personalScope,
  queryKeysToInvalidate = [],
}: Props) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState(() => format(defaultDate, "yyyy-MM-dd"));
  const [endDate, setEndDate] = useState(() => format(defaultDate, "yyyy-MM-dd"));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [allDay, setAllDay] = useState(false);
  const [eventType, setEventType] = useState<string>("meeting");
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>("medium");
  const [status, setStatus] = useState("planned");
  const [completionPercentage, setCompletionPercentage] = useState("0");
  const [projectId, setProjectId] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  useEffect(() => {
    if (open) {
      const d = format(defaultDate, "yyyy-MM-dd");
      setStartDate(d);
      setEndDate(d);
    }
  }, [open, defaultDate]);

  const mutation = useMutation({
    mutationFn: async () => {
      let startAt: string;
      let endAt: string;
      if (allDay) {
        const start = startOfDay(new Date(`${startDate}T12:00:00`));
        const end = endOfDay(new Date(`${endDate}T12:00:00`));
        startAt = start.toISOString();
        endAt = end.toISOString();
      } else {
        startAt = toLocalIso(startDate, startTime);
        endAt = toLocalIso(endDate, endTime);
        if (new Date(endAt) <= new Date(startAt)) {
          throw new Error("End must be after start");
        }
      }

      const links =
        linkUrl.trim().length > 0
          ? [{ title: linkTitle.trim() || "Link", url: linkUrl.trim() }]
          : [];

      await api.customProductivity.createCalendarEvent(workspaceId, {
        title: title.trim(),
        description: description.trim(),
        startAt,
        endAt,
        allDay,
        eventType,
        priority,
        status,
        completionPercentage: Math.min(100, Math.max(0, Number(completionPercentage) || 0)),
        projectId: projectId || undefined,
        links,
      });
    },
    onSuccess: () => {
      toast.success("Event added");
      onOpenChange(false);
      setTitle("");
      setDescription("");
      setLinkTitle("");
      setLinkUrl("");
      setProjectId("");
      setCompletionPercentage("0");
      setAllDay(false);
      setEventType("meeting");
      setPriority("medium");
      setStatus("planned");
      queryKeysToInvalidate.forEach((key) =>
        queryClient.invalidateQueries({ queryKey: key as unknown[] }),
      );
      queryClient.invalidateQueries({ queryKey: ["custom-hub", workspaceId] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiClientError ? err.message : (err as Error).message || "Save failed",
      );
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    void mutation.mutateAsync();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-lg">
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>New calendar entry</SheetTitle>
            <SheetDescription>
              {personalScope
                ? "Adds an entry to your personal work calendar."
                : "Visible on the workspace calendar for your team."}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-6 flex-1 space-y-4">
            <div className="space-y-1">
              <Label htmlFor="cal-title">Title</Label>
              <Input
                id="cal-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Review with client"
                maxLength={200}
                autoFocus
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="cal-desc">Description / agenda</Label>
              <Textarea
                id="cal-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Goals, attendees, agenda items…"
                rows={4}
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                id="cal-allday"
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="h-4 w-4 rounded border border-input"
              />
              <Label htmlFor="cal-allday" className="font-normal">
                All day
              </Label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Start date</Label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              {!allDay ? (
                <div className="space-y-1">
                  <Label>Start time</Label>
                  <Input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>End date</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
              {!allDay ? (
                <div className="space-y-1">
                  <Label>End time</Label>
                  <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Type</Label>
                <Select value={eventType} onValueChange={setEventType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EVENT_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Priority</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as typeof priority)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p} className="capitalize">
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cal-pct">Progress %</Label>
                <Input
                  id="cal-pct"
                  type="number"
                  min={0}
                  max={100}
                  value={completionPercentage}
                  onChange={(e) => setCompletionPercentage(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Project (optional)</Label>
              <Select
                value={projectId || "__none"}
                onValueChange={(v) => setProjectId(v === "__none" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Workspace-wide" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">Workspace-wide</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="rounded-lg border border-border/80 bg-muted/30 p-3 space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Resource link (optional)</p>
              <Input
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="Link label (e.g. Figma, Meet)"
              />
              <Input
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://"
                type="url"
              />
            </div>
          </div>

          <SheetFooter className="mt-6 gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save event"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
