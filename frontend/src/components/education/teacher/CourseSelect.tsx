import { Input } from "@/components/ui/input";

type Props = {
  courses: string[];
  value: string;
  onChange: (course: string) => void;
  disabled?: boolean;
  className?: string;
  allowFreeText?: boolean;
};

/** Dropdown of the teacher's assigned courses; free text only when allowed (e.g. dept head). */
export function CourseSelect({
  courses,
  value,
  onChange,
  disabled,
  className,
  allowFreeText = false,
}: Props) {
  if (courses.length <= 1 && !allowFreeText) {
    const only = courses[0] ?? value;
    return (
      <Input
        className={className}
        value={only}
        readOnly
        disabled={disabled}
        title="Your assigned course"
      />
    );
  }

  if (allowFreeText) {
    return (
      <Input
        className={className}
        list="teacher-course-list"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder="Course"
      />
    );
  }

  return (
    <select
      className={`h-10 rounded-md border border-input bg-background px-3 text-sm ${className ?? ""}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
    >
      {courses.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </select>
  );
}
