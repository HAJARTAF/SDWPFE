import { toast } from "sonner";
import { ApiClientError } from "./api";

const DEFAULT_SUCCESS_MS = 4000;
const DEFAULT_ERROR_MS = 6000;
const DEFAULT_WARNING_MS = 5000;

export function formatErrorMessage(err: unknown, fallback = "Something went wrong."): string {
  if (err instanceof ApiClientError) {
    const details = err.details;
    if (details && typeof details === "object" && !Array.isArray(details)) {
      const parts = Object.entries(details as Record<string, string>).map(([k, v]) => `${k}: ${v}`);
      if (parts.length) return `${err.message} (${parts.join("; ")})`;
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}

type ToastOpts = {
  id?: string;
  duration?: number;
  description?: string;
};

export const notify = {
  success(message: string, opts?: ToastOpts) {
    toast.success(message, {
      id: opts?.id ?? `ok:${message}`,
      duration: opts?.duration ?? DEFAULT_SUCCESS_MS,
      description: opts?.description,
    });
  },

  error(message: string, opts?: ToastOpts) {
    toast.error(message, {
      id: opts?.id ?? `err:${message}`,
      duration: opts?.duration ?? DEFAULT_ERROR_MS,
      description: opts?.description,
    });
  },

  warning(message: string, opts?: ToastOpts) {
    toast.warning(message, {
      id: opts?.id ?? `warn:${message}`,
      duration: opts?.duration ?? DEFAULT_WARNING_MS,
      description: opts?.description,
    });
  },

  info(message: string, opts?: ToastOpts) {
    toast.message(message, {
      id: opts?.id ?? `info:${message}`,
      duration: opts?.duration ?? DEFAULT_SUCCESS_MS,
      description: opts?.description,
    });
  },

  apiError(err: unknown, fallback?: string, opts?: ToastOpts) {
    const message = formatErrorMessage(err, fallback);
    notify.error(message, { id: opts?.id ?? "api-error", ...opts });
    return message;
  },
};

/** Scroll a section into view after a successful action (no route change). */
export function scrollToRef(
  ref: { current: HTMLElement | null },
  block: ScrollLogicalPosition = "start",
) {
  ref.current?.scrollIntoView({ behavior: "smooth", block });
}
