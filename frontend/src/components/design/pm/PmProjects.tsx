import { PmProjectsDashboard } from "./PmProjectsDashboard";

/** PM Dashboard Projects — real API + MongoDB (see PmProjectsDashboard). */
export function PmProjects(props: { workspaceId?: string; sector: string }) {
  return <PmProjectsDashboard workspaceId={props.workspaceId} sector={props.sector} />;
}
