import { AlertCircle, Database, RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiClientError } from "@/lib/api";
import type { MarketingHub } from "@/lib/api";

export function DataSourceBanner({
  workspaceId,
  isOffline,
  isLoading,
  isConnected,
  apiError,
  hub,
  onRetry,
}: {
  workspaceId?: string;
  isOffline: boolean;
  isLoading?: boolean;
  isConnected?: boolean;
  apiError?: unknown;
  hub: MarketingHub;
  onRetry?: () => void;
}) {
  if (!workspaceId) {
    return (
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
        <p className="font-medium text-amber-900 dark:text-amber-200">Workspace requis</p>
        <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-1">
          Ouvrez ce dashboard depuis l&apos;accueil workspace, ou ajoutez{" "}
          <code className="text-[11px]">?ws=VOTRE_ID_WORKSPACE</code> dans l&apos;URL.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
        <RefreshCw className="h-4 w-4 animate-spin shrink-0" />
        Connexion à l&apos;API marketing…
      </div>
    );
  }

  if (isConnected && hub.meta?.dataSource === "mongodb") {
    return (
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm">
        <div className="flex items-start gap-3">
          <Database className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
          <div>
            <p className="font-medium text-emerald-900 dark:text-emerald-100">
              Connecté — API + MongoDB
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {hub.meta.description ?? "Données synchronisées depuis la base."}
              {hub.meta.spendingRecordCount !== undefined && (
                <> · {hub.meta.spendingRecordCount} dépense(s) enregistrée(s)</>
              )}
              {hub.meta.syncedAt && <> · sync {new Date(hub.meta.syncedAt).toLocaleTimeString()}</>}
            </p>
          </div>
        </div>
        {onRetry && (
          <Button size="sm" variant="ghost" onClick={() => void onRetry()}>
            <RefreshCw className="h-3 w-3 mr-1" /> Actualiser
          </Button>
        )}
      </div>
    );
  }

  if (apiError) {
    let msg =
      apiError instanceof ApiClientError
        ? apiError.status === 401
          ? "Session expirée — reconnectez-vous."
          : apiError.status === 403
            ? "Accès refusé — vérifiez votre rôle Marketing sur ce workspace."
            : apiError.message
        : "Erreur API";
    if (apiError instanceof ApiClientError && apiError.status === 404) {
      if (msg.includes("Route not found") && msg.includes("marketing/hub")) {
        msg =
          "Route marketing absente sur le backend — redémarrez le serveur : cd backend && npm run dev";
      } else if (msg.includes("Workspace not found")) {
        msg = "Workspace introuvable ou mauvais tenant — vérifiez ?ws= dans l'URL.";
      }
    }
    return (
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
          <div>
            <p className="font-medium text-red-900 dark:text-red-200">
              Erreur API (pas le mode démo)
            </p>
            <p className="text-xs text-red-800/80 dark:text-red-300/80 mt-1">{msg}</p>
          </div>
        </div>
        {onRetry && (
          <Button size="sm" variant="outline" onClick={() => void onRetry()}>
            Réessayer
          </Button>
        )}
      </div>
    );
  }

  if (isOffline) {
    return (
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
        <div className="flex items-start gap-3">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-medium text-amber-900 dark:text-amber-200">Backend injoignable</p>
            <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-1">
              Démarrez MongoDB puis le backend :{" "}
              <code className="text-[11px]">cd backend && npm run dev</code>. Vérifiez{" "}
              <code className="text-[11px]">http://localhost:5000/api/health</code>. Chiffres démo
              affichés en attendant.
            </p>
          </div>
        </div>
        {onRetry && (
          <Button size="sm" variant="outline" onClick={() => void onRetry()}>
            Réessayer
          </Button>
        )}
      </div>
    );
  }

  return null;
}
