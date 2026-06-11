export const HR_DOC_TYPES = [
  { value: "contract", label: "Contract" },
  { value: "id_card", label: "ID card" },
  { value: "salary_slip", label: "Payslip" },
  { value: "salary_certificate", label: "Salary certificate" },
  { value: "hr_notice", label: "HR notice" },
  { value: "internal_policy", label: "Internal policy" },
  { value: "certificate", label: "Certificate" },
  { value: "warning", label: "Warning" },
  { value: "performance_review", label: "Performance review" },
  { value: "administrative", label: "Administrative" },
  { value: "other", label: "Other" },
] as const;

export type HrDocType = (typeof HR_DOC_TYPES)[number]["value"];
export type HrDestinationType = "employee" | "employees" | "department" | "company";

const DOC_TYPE_LABELS = Object.fromEntries(HR_DOC_TYPES.map((t) => [t.value, t.label])) as Record<
  string,
  string
>;

const DESTINATION_LABELS: Record<HrDestinationType, string> = {
  company: "Company-wide",
  department: "Department",
  employees: "Selected employees",
  employee: "Personal",
};

export function formatHrDocType(docType?: string): string {
  if (!docType) return "Document";
  return DOC_TYPE_LABELS[docType] ?? docType.replace(/_/g, " ");
}

export function formatHrDestination(destinationType?: string): string {
  if (!destinationType) return "Shared with you";
  return DESTINATION_LABELS[destinationType as HrDestinationType] ?? destinationType;
}

export function fileNameFromUrl(fileUrl?: string): string | null {
  if (!fileUrl) return null;
  const segment = fileUrl.split("/").pop();
  if (!segment) return null;
  try {
    return decodeURIComponent(segment.replace(/^\d+-/, ""));
  } catch {
    return segment.replace(/^\d+-/, "");
  }
}
