import { HrDepartment } from "../models/HrDepartment.js";
import { HrEmployee } from "../models/HrEmployee.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

/**
 * Ensures an HR workspace has a default department and employee rows for members.
 */
export async function ensureHrWorkspaceSeed({ tenantId, workspaceId }) {
  const s = scope(tenantId, workspaceId);
  const deptCount = await HrDepartment.countDocuments(s);
  if (deptCount === 0) {
    await HrDepartment.create({
      ...s,
      name: "General",
      description: "Default department — rename or add departments in Settings.",
    });
  }

  const accesses = await UserWorkspaceAccess.find(s).lean();
  for (const access of accesses) {
    const userId = access.userId;
    const exists = await HrEmployee.exists({ ...s, userId });
    if (exists) continue;
    const user = await User.findById(userId).select("name email").lean();
    await HrEmployee.create({
      ...s,
      userId,
      fullName: user?.name ?? "Employee",
      email: user?.email ?? "",
      status: "active",
      hireDate: new Date(),
    });
  }
}
