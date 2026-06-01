import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type DesignAgencyHub } from "@/lib/api";
import { EMPTY_DESIGN_HUB } from "./emptyHub";
import { getDesignPersona, type DesignPersona } from "./designRoles";
import type { WorkspaceRole } from "@/lib/api";

const HUB_KEY = "design-agency-hub";

export function useDesignAgency(
  workspaceId?: string,
  workspaceRole?: WorkspaceRole | "tenant-admin",
) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);
  const persona: DesignPersona = workspaceRole ? getDesignPersona(workspaceRole) : "project_manager";

  const hubQuery = useQuery({
    queryKey: [HUB_KEY, workspaceId, workspaceRole],
    queryFn: () => api.designAgency.getHub(workspaceId!),
    enabled,
    staleTime: 20_000,
    retry: false,
  });

  const hub: DesignAgencyHub = useMemo(() => {
    if (!enabled || hubQuery.isError || !hubQuery.data) {
      return { ...EMPTY_DESIGN_HUB, persona };
    }
    return { ...hubQuery.data, persona: hubQuery.data.persona ?? persona };
  }, [enabled, hubQuery.isError, hubQuery.data, persona]);

  const isOffline = !enabled || hubQuery.isError;
  const isEmpty =
    enabled &&
    !hubQuery.isLoading &&
    !hubQuery.isError &&
    hub.projects.length === 0 &&
    hub.tasks.length === 0;

  const refresh = useCallback(() => {
    return queryClient.invalidateQueries({ queryKey: [HUB_KEY, workspaceId] });
  }, [queryClient, workspaceId]);

  return {
    hub,
    persona: hub.persona as DesignPersona,
    isOffline,
    isEmpty,
    isLoading: enabled && hubQuery.isLoading,
    refresh,
  };
}
