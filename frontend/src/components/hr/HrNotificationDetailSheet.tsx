import { useEffect, useState } from "react";
import { format } from "date-fns";
import { ExternalLink } from "lucide-react";
import { api, ApiClientError, type HrNotification, type HrNotificationDetail } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatNotificationKind } from "@/modules/hr/notificationLabels";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

function actionHref(href: string) {
  if (href.startsWith("http://") || href.startsWith("https://")) return href;
  return `${API_URL}${href.startsWith("/") ? href : `/${href}`}`;
}

export function HrNotificationDetailSheet({
  workspaceId,
  notificationId,
  open,
  onOpenChange,
}: {
  workspaceId: string;
  notificationId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [notification, setNotification] = useState<HrNotification | null>(null);
  const [detail, setDetail] = useState<HrNotificationDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !notificationId) {
      setNotification(null);
      setDetail(null);
      setError(null);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await api.hr.getNotificationDetail(workspaceId, notificationId);
        if (!cancelled) {
          setNotification(data.notification);
          setDetail(data.detail);
        }
      } catch (e) {
        if (!cancelled) {
          setNotification(null);
          setDetail(null);
          setError(e instanceof ApiClientError ? e.message : "Could not load notification details");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [workspaceId, notificationId, open]);

  const sentAt = notification?.createdAt
    ? format(new Date(notification.createdAt), "EEEE, MMM d, yyyy · h:mm a")
    : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{notification?.title ?? "Notification"}</SheetTitle>
          <SheetDescription>
            {loading ? "Loading details…" : sentAt ?? "Full notification details"}
          </SheetDescription>
        </SheetHeader>

        {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

        {notification && !loading ? (
          <div className="mt-6 space-y-5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{formatNotificationKind(detail?.kind)}</Badge>
              {!notification.readAt ? <Badge variant="outline">Unread</Badge> : null}
            </div>

            {notification.body ? (
              <p className="text-muted-foreground whitespace-pre-wrap">{notification.body}</p>
            ) : null}

            {detail?.fields && detail.fields.length > 0 ? (
              <dl className="space-y-3">
                {detail.fields.map((f) => (
                  <div key={`${f.label}-${f.value}`}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {f.label}
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap">{f.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {detail?.body ? (
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Message
                </p>
                <p className="mt-1 whitespace-pre-wrap">{detail.body}</p>
              </div>
            ) : null}

            {detail?.actions && detail.actions.length > 0 ? (
              <div className="flex flex-col gap-2">
                {detail.actions.map((action) => (
                  <Button key={action.href} asChild className="w-full" variant="default">
                    <a
                      href={actionHref(action.href)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {action.label}
                      {action.external !== false ? (
                        <ExternalLink className="ml-2 h-3.5 w-3.5 opacity-70" />
                      ) : null}
                    </a>
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
