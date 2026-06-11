/** First http(s) URL in free text (e.g. meeting link pasted by HR in description). */
export function extractFirstUrl(text?: string | null): string | null {
  if (!text) return null;
  const match = String(text).match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;
  return match[0].replace(/[.,;:)]+$/, "");
}
