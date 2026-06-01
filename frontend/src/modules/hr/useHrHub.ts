import { useCallback, useEffect, useState } from "react";
import { api, type HrHub } from "@/lib/api";

export function useHrHub(workspaceId: string | undefined) {
  const [hub, setHub] = useState<HrHub | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!workspaceId) {
      setHub(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.hr.getHub(workspaceId);
      setHub(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load HR hub");
      setHub(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { hub, loading, error, refresh };
}
