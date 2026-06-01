import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import { api, ApiClientError, type HrEmployee, type WorkspaceRole } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { getInviteRoleOptions } from "@/modules/sectors/inviteRoles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "sonner";

const CURRENCIES = ["USD", "EUR", "MAD", "GBP"] as const;

export function HrEmployees({
  workspaceId,
  workspaceContext,
}: {
  workspaceId: string;
  workspaceContext?: WorkspaceContext;
}) {
  const { user, tenant } = useAuth();
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [members, setMembers] = useState<Array<{ userId: string; name: string; email: string }>>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [userId, setUserId] = useState("");
  const [fullName, setFullName] = useState("");
  const [position, setPosition] = useState("");
  const [baseSalary, setBaseSalary] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [addEmail, setAddEmail] = useState("");
  const [addName, setAddName] = useState("");
  const [addPosition, setAddPosition] = useState("");
  const [addBaseSalary, setAddBaseSalary] = useState("");
  const [addBonus, setAddBonus] = useState("");
  const [addDeductions, setAddDeductions] = useState("");
  const [addCurrency, setAddCurrency] = useState<string>("MAD");
  const [addRole, setAddRole] = useState<WorkspaceRole>("member");
  const [addPassword, setAddPassword] = useState("");
  const [addPasswordConfirm, setAddPasswordConfirm] = useState("");
  const [sendInviteEmail, setSendInviteEmail] = useState(false);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [inviteAcceptUrl, setInviteAcceptUrl] = useState<string | null>(null);
  const [inviteEmailSent, setInviteEmailSent] = useState<boolean | null>(null);

  const canManageEmployees = Boolean(
    workspaceId &&
      user &&
      (user.role === "Admin" ||
        user.role === "SuperAdmin" ||
        workspaceContext?.access.capabilities.inviteMembers ||
        workspaceContext?.access.workspaceRole === "hr_manager"),
  );

  const roleOptions = useMemo(
    () => getInviteRoleOptions(tenant?.sector ?? "hr", workspaceContext?.workspace.type),
    [tenant?.sector, workspaceContext?.workspace.type],
  );

  useEffect(() => {
    if (!roleOptions.length) return;
    if (!roleOptions.some((o) => o.value === addRole)) {
      setAddRole(roleOptions[0]?.value ?? "member");
    }
  }, [roleOptions, addRole]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [{ employees: rows }, { members: m }] = await Promise.all([
        api.hr.listEmployees(workspaceId),
        api.workspaces.listMembers(workspaceId),
      ]);
      setEmployees(rows);
      const existing = new Set(rows.map((e) => e.userId));
      setMembers(
        m
          .filter((x) => x.user?.id && !existing.has(x.user.id))
          .map((x) => ({
            userId: x.user!.id,
            name: x.user!.name,
            email: x.user!.email,
          })),
      );
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not load employees";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  function resetAddForm() {
    setAddError(null);
    setInviteAcceptUrl(null);
    setInviteEmailSent(null);
    setAddEmail("");
    setAddName("");
    setAddPosition("");
    setAddBaseSalary("");
    setAddBonus("");
    setAddDeductions("");
    setAddCurrency("MAD");
    setAddPassword("");
    setAddPasswordConfirm("");
    setSendInviteEmail(false);
  }

  function openAdd() {
    resetAddForm();
    setAddOpen(true);
  }

  async function submitAddEmployee() {
    if (!workspaceId || !canManageEmployees) return;
    const email = addEmail.trim();
    if (!email) return;

    if (addPassword.length < 8) {
      setAddError("Password must be at least 8 characters.");
      return;
    }
    if (addPassword !== addPasswordConfirm) {
      setAddError("Passwords do not match.");
      return;
    }

    setAddError(null);
    setInviteAcceptUrl(null);
    setInviteEmailSent(null);
    setAddSubmitting(true);
    try {
      const res = await api.hr.provisionEmployee(workspaceId, {
        email,
        password: addPassword,
        fullName: addName.trim() || undefined,
        position: addPosition.trim() || undefined,
        baseSalary: Number(addBaseSalary) || 0,
        monthlyBonus: Number(addBonus) || 0,
        monthlyDeductions: Number(addDeductions) || 0,
        currency: addCurrency,
        workspaceRole: addRole,
        sendInvite: sendInviteEmail,
      });

      if (res.mode === "added") {
        toast.success(
          res.accountCreated
            ? `${addName.trim() || email} added — they can sign in with this email and password`
            : `${addName.trim() || email} added to employees`,
        );
        resetAddForm();
        setAddOpen(false);
        await load();
        return;
      }

      setInviteAcceptUrl(res.acceptUrl ?? null);
      setInviteEmailSent(res.emailSent === true);
      if (res.emailError && !res.emailSent) {
        setAddError(`Employee invited but email failed: ${res.emailError}`);
      } else {
        toast.success(
          res.emailSent
            ? `Invitation sent to ${email} — HR profile will be created when they join`
            : "Invitation created — share the link so they can join",
        );
      }
      await load();
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "Could not add employee.";
      setAddError(msg);
      toast.error(msg);
    } finally {
      setAddSubmitting(false);
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !fullName.trim()) return;
    try {
      await api.hr.createEmployee(workspaceId, {
        userId,
        fullName: fullName.trim(),
        position,
        baseSalary: Number(baseSalary) || 0,
      });
      toast.success("Employee profile created");
      setUserId("");
      setFullName("");
      setPosition("");
      setBaseSalary("");
      await load();
    } catch (e) {
      toast.error(e instanceof ApiClientError ? e.message : "Could not create employee profile");
    }
  }

  if (loading) return <HrLoading />;

  const addButton = (
    <Button
      type="button"
      size="sm"
      style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
      onClick={openAdd}
      disabled={!canManageEmployees}
    >
      <UserPlus className="mr-2 h-4 w-4" />
      Add employee
    </Button>
  );

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="Employees"
        description="Add people with payroll details and a login password. New accounts are created immediately; existing company users keep their email and get an updated password if you set one."
        action={addButton}
      />

      {loadError ? (
        <Panel title="Could not load data">
          <p className="text-sm text-destructive">{loadError}</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => load()}>
            Retry
          </Button>
        </Panel>
      ) : null}

      <Panel title="Quick add — workspace member">
        <p className="mb-4 text-sm text-muted-foreground">
          {members.length > 0
            ? "Someone already joined this workspace but has no HR profile yet? Link them here."
            : "Everyone in this workspace already has an HR profile, or use Add employee above for new people."}
        </p>
        {members.length > 0 ? (
          <form onSubmit={onCreate} className="grid gap-3 sm:grid-cols-2">
            <select
              className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:col-span-2"
              value={userId}
              onChange={(e) => {
                setUserId(e.target.value);
                const m = members.find((x) => x.userId === e.target.value);
                if (m) {
                  setFullName(m.name);
                  setAddEmail(m.email);
                }
              }}
              required
            >
              <option value="">Select workspace member…</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name} ({m.email})
                </option>
              ))}
            </select>
            <Input
              placeholder="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <Input placeholder="Position" value={position} onChange={(e) => setPosition(e.target.value)} />
            <Input
              placeholder="Base salary"
              type="number"
              value={baseSalary}
              onChange={(e) => setBaseSalary(e.target.value)}
            />
            <Button type="submit" className="w-fit sm:col-span-2">
              Create HR profile
            </Button>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">{addButton}</div>
        )}
      </Panel>

      <Sheet open={addOpen} onOpenChange={setAddOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Add employee</SheetTitle>
            <SheetDescription>
              {canManageEmployees
                ? "Set a password they will use to sign in. New people get an account right away; existing company users are linked to this workspace with the salary details below."
                : "You need HR manager or admin access to add employees."}
            </SheetDescription>
          </SheetHeader>
          {canManageEmployees ? (
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="hr-add-email" className="text-sm font-medium">
                  Email
                </label>
                <Input
                  id="hr-add-email"
                  type="email"
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  className="mt-1"
                  disabled={addSubmitting}
                  placeholder="employee@company.com"
                  required
                />
              </div>
              <div>
                <label htmlFor="hr-add-name" className="text-sm font-medium">
                  Full name
                </label>
                <Input
                  id="hr-add-name"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  className="mt-1"
                  disabled={addSubmitting}
                  placeholder="Jane Doe"
                />
              </div>
              <div>
                <label htmlFor="hr-add-position" className="text-sm font-medium">
                  Position
                </label>
                <Input
                  id="hr-add-position"
                  value={addPosition}
                  onChange={(e) => setAddPosition(e.target.value)}
                  className="mt-1"
                  disabled={addSubmitting}
                  placeholder="Accountant"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="hr-add-salary" className="text-sm font-medium">
                    Base salary
                  </label>
                  <Input
                    id="hr-add-salary"
                    type="number"
                    min={0}
                    value={addBaseSalary}
                    onChange={(e) => setAddBaseSalary(e.target.value)}
                    className="mt-1"
                    disabled={addSubmitting}
                  />
                </div>
                <div>
                  <label htmlFor="hr-add-currency" className="text-sm font-medium">
                    Currency
                  </label>
                  <select
                    id="hr-add-currency"
                    value={addCurrency}
                    onChange={(e) => setAddCurrency(e.target.value)}
                    disabled={addSubmitting}
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="hr-add-bonus" className="text-sm font-medium">
                    Monthly bonus
                  </label>
                  <Input
                    id="hr-add-bonus"
                    type="number"
                    min={0}
                    value={addBonus}
                    onChange={(e) => setAddBonus(e.target.value)}
                    className="mt-1"
                    disabled={addSubmitting}
                  />
                </div>
                <div>
                  <label htmlFor="hr-add-deductions" className="text-sm font-medium">
                    Monthly deductions
                  </label>
                  <Input
                    id="hr-add-deductions"
                    type="number"
                    min={0}
                    value={addDeductions}
                    onChange={(e) => setAddDeductions(e.target.value)}
                    className="mt-1"
                    disabled={addSubmitting}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="hr-add-password" className="text-sm font-medium">
                  Login password
                </label>
                <Input
                  id="hr-add-password"
                  type="password"
                  autoComplete="new-password"
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  className="mt-1"
                  disabled={addSubmitting}
                  placeholder="At least 8 characters"
                  required
                  minLength={8}
                />
              </div>
              <div>
                <label htmlFor="hr-add-password-confirm" className="text-sm font-medium">
                  Confirm password
                </label>
                <Input
                  id="hr-add-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={addPasswordConfirm}
                  onChange={(e) => setAddPasswordConfirm(e.target.value)}
                  className="mt-1"
                  disabled={addSubmitting}
                  placeholder="Repeat password"
                  required
                  minLength={8}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Share this password with the employee securely. They sign in on the login page with their email.
                </p>
              </div>
              <div>
                <label htmlFor="hr-add-role" className="text-sm font-medium">
                  Workspace role
                </label>
                <select
                  id="hr-add-role"
                  value={addRole}
                  onChange={(e) => setAddRole(e.target.value as WorkspaceRole)}
                  disabled={addSubmitting}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {roleOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  checked={sendInviteEmail}
                  onChange={(e) => setSendInviteEmail(e.target.checked)}
                  disabled={addSubmitting}
                  className="rounded border-input"
                />
                Also email an invitation link (optional — account is already created with the password above)
              </label>
              {addError ? <p className="text-sm text-destructive">{addError}</p> : null}
              {inviteAcceptUrl ? (
                <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
                  <div className="font-medium text-foreground">Invitation link</div>
                  {inviteEmailSent ? (
                    <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                      Email sent with the accept link.
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Share this link if email was not delivered:
                    </p>
                  )}
                  <Input readOnly className="mt-2 font-mono text-xs" value={inviteAcceptUrl} />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => {
                      void navigator.clipboard.writeText(inviteAcceptUrl);
                      toast.success("Link copied");
                    }}
                  >
                    Copy link
                  </Button>
                </div>
              ) : null}
              <SheetFooter className="px-0 sm:flex-col sm:space-x-0">
                <Button
                  type="button"
                  className="w-full"
                  style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
                  disabled={
                    addSubmitting ||
                    !addEmail.trim() ||
                    addPassword.length < 8 ||
                    addPassword !== addPasswordConfirm
                  }
                  onClick={() => void submitAddEmployee()}
                >
                  {addSubmitting ? "Adding…" : "Add employee"}
                </Button>
              </SheetFooter>
            </div>
          ) : (
            <div className="mt-6 space-y-4 text-sm text-muted-foreground">
              <p>Ask a tenant admin to grant HR manager access, or add employees from workspace home.</p>
              <Button asChild variant="outline" className="w-full">
                <Link to="/app">Open workspace home</Link>
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Panel title={`Employees (${employees.length})`}>
        {employees.length === 0 ? (
          <HrEmpty message="No employees yet. Use Add employee to create profiles and invite new people." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2 pr-4">Name</th>
                  <th className="pb-2 pr-4">Position</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2 pr-4">Salary</th>
                  <th className="pb-2 pr-4">Primes</th>
                  <th className="pb-2">Cuts</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => (
                  <tr key={e.id} className="border-b border-border/50">
                    <td className="py-2 pr-4 font-medium">{e.fullName}</td>
                    <td className="py-2 pr-4">{e.position || "—"}</td>
                    <td className="py-2 pr-4">{e.status}</td>
                    <td className="py-2 pr-4 tabular-nums">
                      {(e.baseSalary ?? 0).toLocaleString(undefined, {
                        style: "currency",
                        currency: e.currency ?? "USD",
                      })}
                    </td>
                    <td className="py-2 pr-4 tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{(e.monthlyBonus ?? 0).toLocaleString(undefined, {
                        style: "currency",
                        currency: e.currency ?? "USD",
                      })}
                    </td>
                    <td className="py-2 tabular-nums text-amber-700 dark:text-amber-400">
                      −{(e.monthlyDeductions ?? 0).toLocaleString(undefined, {
                        style: "currency",
                        currency: e.currency ?? "USD",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
