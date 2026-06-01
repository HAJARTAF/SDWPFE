import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ContentWorkflowStatus, DesignContentPost } from "@/lib/api";
import { POST_TYPES, PLATFORMS } from "@/modules/design/social/socialConstants";

export type PostFormState = {
  title: string;
  caption: string;
  platform: string;
  contentType: string;
  scheduledDate: string;
  scheduledTime: string;
  workflowStatus: ContentWorkflowStatus;
  approvalStatus: string;
  priority: string;
  hashtags: string;
  notes: string;
  campaignId: string;
  assignedDesignerId: string;
  adBudget: string;
};

export function postToForm(post?: DesignContentPost | null, defaultDate?: Date): PostFormState {
  const d = post?.scheduledAt ? new Date(post.scheduledAt) : (defaultDate ?? new Date());
  return {
    title: post?.title ?? "",
    caption: post?.caption ?? "",
    platform: post?.platform ?? "Instagram",
    contentType: post?.contentType ?? "instagram_post",
    scheduledDate: format(d, "yyyy-MM-dd"),
    scheduledTime: format(d, "HH:mm"),
    workflowStatus: (post?.workflowStatus ?? post?.status ?? "draft") as ContentWorkflowStatus,
    approvalStatus: post?.approvalStatus ?? "pending",
    priority: post?.priority ?? "medium",
    hashtags: (post?.hashtags ?? []).join(", "),
    notes: post?.notes ?? "",
    campaignId: post?.campaignId ?? "",
    assignedDesignerId: post?.assignedDesignerId ?? "",
    adBudget: String(post?.adBudget ?? ""),
  };
}

export function formToPayload(form: PostFormState) {
  const scheduledAt = new Date(`${form.scheduledDate}T${form.scheduledTime}:00`).toISOString();
  return {
    title: form.title.trim(),
    caption: form.caption,
    description: form.caption,
    platform: form.platform,
    contentType: form.contentType,
    postType: form.contentType,
    scheduledAt,
    workflowStatus: form.workflowStatus,
    approvalStatus: form.approvalStatus,
    priority: form.priority,
    hashtags: form.hashtags
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean),
    notes: form.notes,
    campaignId: form.campaignId || undefined,
    assignedDesignerId: form.assignedDesignerId || undefined,
    adBudget: form.adBudget ? Number(form.adBudget) : 0,
  };
}

export function PostEditorSheet({
  open,
  onOpenChange,
  title,
  subtitle,
  form,
  setForm,
  campaigns,
  designers,
  saving,
  onSubmit,
  onDelete,
  promotionFields,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  subtitle?: string;
  form: PostFormState;
  setForm: React.Dispatch<React.SetStateAction<PostFormState>>;
  campaigns: Array<{ id: string; name: string }>;
  designers: Array<{ userId: string; name: string }>;
  saving: boolean;
  onSubmit: () => void;
  onDelete?: () => void;
  promotionFields?: React.ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          {subtitle ? <SheetDescription>{subtitle}</SheetDescription> : null}
        </SheetHeader>
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <Field label="Title" required>
            <Input
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              required
            />
          </Field>
          <Field label="Caption / description">
            <textarea
              rows={4}
              value={form.caption}
              onChange={(e) => setForm((f) => ({ ...f, caption: e.target.value }))}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Platform">
              <select
                value={form.platform}
                onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value }))}
                className="h-10 w-full rounded-md border border-input px-2 text-sm"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Post type">
              <select
                value={form.contentType}
                onChange={(e) => setForm((f) => ({ ...f, contentType: e.target.value }))}
                className="h-10 w-full rounded-md border border-input px-2 text-sm"
              >
                {POST_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" required>
              <Input
                type="date"
                value={form.scheduledDate}
                onChange={(e) => setForm((f) => ({ ...f, scheduledDate: e.target.value }))}
                required
              />
            </Field>
            <Field label="Time" required>
              <Input
                type="time"
                value={form.scheduledTime}
                onChange={(e) => setForm((f) => ({ ...f, scheduledTime: e.target.value }))}
                required
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Workflow status">
              <select
                value={form.workflowStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    workflowStatus: e.target.value as ContentWorkflowStatus,
                  }))
                }
                className="h-10 w-full rounded-md border border-input px-2 text-sm"
              >
                {(
                  [
                    "draft",
                    "waiting_for_design",
                    "in_review",
                    "approved",
                    "scheduled",
                    "published",
                    "cancelled",
                  ] as const
                ).map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Priority">
              <select
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                className="h-10 w-full rounded-md border border-input px-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </Field>
          </div>
          <Field label="Hashtags (comma-separated)">
            <Input
              value={form.hashtags}
              onChange={(e) => setForm((f) => ({ ...f, hashtags: e.target.value }))}
              placeholder="#brand, #launch"
            />
          </Field>
          <Field label="Campaign">
            <select
              value={form.campaignId}
              onChange={(e) => setForm((f) => ({ ...f, campaignId: e.target.value }))}
              className="h-10 w-full rounded-md border border-input px-2 text-sm"
            >
              <option value="">— None —</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Assigned designer">
            <select
              value={form.assignedDesignerId}
              onChange={(e) => setForm((f) => ({ ...f, assignedDesignerId: e.target.value }))}
              className="h-10 w-full rounded-md border border-input px-2 text-sm"
            >
              <option value="">— Unassigned —</option>
              {designers.map((d) => (
                <option key={d.userId} value={d.userId}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          {promotionFields ?? (
            <Field label="Content budget ($)">
              <Input
                type="number"
                min={0}
                value={form.adBudget}
                onChange={(e) => setForm((f) => ({ ...f, adBudget: e.target.value }))}
              />
            </Field>
          )}
          <Field label="Notes">
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </Field>
          <Button type="submit" className="w-full" disabled={saving || !form.title.trim()}>
            {saving ? "Saving…" : "Save content"}
          </Button>
          {onDelete ? (
            <Button
              type="button"
              variant="destructive"
              className="w-full"
              onClick={onDelete}
              disabled={saving}
            >
              Delete
            </Button>
          ) : null}
        </form>
      </SheetContent>
    </Sheet>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-sm font-medium">
        {label}
        {required ? " *" : ""}
      </label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
