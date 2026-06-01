import type { QueryClient } from "@tanstack/react-query";

/** Keep education hubs aligned when any role changes shared data */
export const EDUCATION_HUB_KEYS = [
  "admin-education-hub",
  "student-education-hub",
  "teacher-education-hub",
] as const;

export const EDUCATION_LIVE_QUERY = {
  staleTime: 20_000,
  refetchInterval: 25_000,
  refetchOnWindowFocus: true,
} as const;

export async function invalidateEducationHubs(queryClient: QueryClient, workspaceId?: string) {
  for (const key of EDUCATION_HUB_KEYS) {
    await queryClient.invalidateQueries({
      queryKey: workspaceId ? [key, workspaceId] : [key],
    });
  }
}
