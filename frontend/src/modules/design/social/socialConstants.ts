import type { ContentWorkflowStatus } from "@/lib/api";

export const WORKFLOW_STATUS_META: Record<
  ContentWorkflowStatus,
  { label: string; color: string; bg: string }
> = {
  draft: { label: "Draft", color: "text-slate-600", bg: "bg-slate-500/15 border-slate-500/30" },
  waiting_for_design: {
    label: "Waiting for Design",
    color: "text-violet-700",
    bg: "bg-violet-500/15 border-violet-500/30",
  },
  in_review: {
    label: "In Review",
    color: "text-amber-700",
    bg: "bg-amber-500/15 border-amber-500/30",
  },
  approved: {
    label: "Approved",
    color: "text-emerald-700",
    bg: "bg-emerald-500/15 border-emerald-500/30",
  },
  scheduled: { label: "Scheduled", color: "text-sky-700", bg: "bg-sky-500/15 border-sky-500/30" },
  published: {
    label: "Published",
    color: "text-green-800",
    bg: "bg-green-500/15 border-green-500/30",
  },
  cancelled: { label: "Cancelled", color: "text-red-700", bg: "bg-red-500/15 border-red-500/30" },
};

export const POST_TYPES = [
  { value: "instagram_post", label: "Instagram Post" },
  { value: "reel", label: "Reel" },
  { value: "story", label: "Story" },
  { value: "tiktok", label: "TikTok" },
  { value: "facebook_post", label: "Facebook Post" },
  { value: "linkedin_post", label: "LinkedIn Post" },
  { value: "youtube_short", label: "YouTube Short" },
  { value: "ad_campaign", label: "Advertisement Campaign" },
  { value: "carousel", label: "Carousel" },
] as const;

export const PLATFORMS = ["Instagram", "TikTok", "Facebook", "LinkedIn", "YouTube", "X"] as const;

export function resolveWorkflowStatus(post: {
  workflowStatus?: string;
  status?: string;
}): ContentWorkflowStatus {
  if (post.workflowStatus) return post.workflowStatus as ContentWorkflowStatus;
  if (post.status === "published") return "published";
  if (post.status === "scheduled") return "scheduled";
  if (post.status === "cancelled") return "cancelled";
  return "draft";
}
