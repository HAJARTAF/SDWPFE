import { useCallback, useEffect, useState } from "react";
import { api, type HrEmployee } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";

export function EmployeeProfile({ workspaceId }: { workspaceId: string }) {
  const [employee, setEmployee] = useState<HrEmployee | null>(null);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { employee: e } = await api.hr.getProfile(workspaceId);
      setEmployee(e);
      setPhone(e.phone ?? "");
      setAddress(e.address ?? "");
    } catch {
      setEmployee(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { employee: e } = await api.hr.updateProfile(workspaceId, { phone, address });
      setEmployee(e);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <HrLoading />;
  if (!employee) {
    return (
      <HrEmpty message="No employee profile linked to your account. Ask HR to create your profile." />
    );
  }

  return (
    <div className="space-y-6">
      <HrPageHeader title="Profile" description="Update contact details visible to HR." />
      <Panel title={employee.fullName}>
        <p className="text-sm text-muted-foreground mb-4">
          {employee.position || "Employee"} · {employee.email}
        </p>
        <form onSubmit={save} className="grid gap-3 max-w-md">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" />
          <Input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Address"
          />
          <Button type="submit" disabled={saving}>
            Save
          </Button>
        </form>
      </Panel>
    </div>
  );
}
