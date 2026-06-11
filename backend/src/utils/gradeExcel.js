import XLSX from "xlsx";

const HEADER_MAP = {
  gradeid: "gradeId",
  id: "gradeId",
  studentemail: "studentEmail",
  email: "studentEmail",
  studentname: "studentName",
  name: "studentName",
  nom: "studentName",
  nomeleve: "studentName",
  class: "className",
  classe: "className",
  classname: "className",
  subject: "subject",
  matiere: "subject",
  title: "title",
  examtitle: "title",
  titre: "title",
  grade: "grade",
  note: "grade",
  maxgrade: "maxGrade",
  max: "maxGrade",
  notemax: "maxGrade",
  coefficient: "coefficient",
  coef: "coefficient",
  comment: "comment",
  commentaire: "comment",
};

export const GRADE_EXPORT_HEADERS = [
  "Grade ID",
  "Student Email",
  "Student Name",
  "Class",
  "Subject",
  "Exam Title",
  "Grade",
  "Max Grade",
  "Coefficient",
  "Comment",
  "Validation Status",
];

function normalizeHeader(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function cellValue(row, index) {
  if (index == null || index < 0) return "";
  const v = row[index];
  if (v == null) return "";
  return String(v).trim();
}

/** Build an .xlsx buffer from export rows. */
export function buildGradesExcelBuffer(rows) {
  const data = [
    GRADE_EXPORT_HEADERS,
    ...rows.map((r) => [
      r.id ?? "",
      r.studentEmail ?? "",
      r.studentName ?? "",
      r.className ?? "",
      r.subject ?? "",
      r.title ?? "",
      r.grade ?? "",
      r.maxGrade ?? "",
      r.coefficient ?? 1,
      r.comment ?? "",
      r.validationStatus ?? "",
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Grades");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

/** Parse first worksheet into raw row objects (values only, no DB resolution). */
export function parseGradesExcelBuffer(buffer) {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];

  const raw = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "" });
  if (!raw.length) return [];

  const colMap = {};
  for (const [index, header] of raw[0].entries()) {
    const key = HEADER_MAP[normalizeHeader(header)];
    if (key) colMap[key] = index;
  }

  const parsed = [];
  for (let i = 1; i < raw.length; i += 1) {
    const row = raw[i];
    if (!row || row.every((c) => String(c ?? "").trim() === "")) continue;

    parsed.push({
      rowNumber: i + 1,
      gradeId: cellValue(row, colMap.gradeId),
      studentEmail: cellValue(row, colMap.studentEmail).toLowerCase(),
      studentName: cellValue(row, colMap.studentName),
      className: cellValue(row, colMap.className),
      subject: cellValue(row, colMap.subject),
      title: cellValue(row, colMap.title),
      gradeRaw: cellValue(row, colMap.grade),
      maxGradeRaw: cellValue(row, colMap.maxGrade),
      coefficientRaw: cellValue(row, colMap.coefficient),
      comment: cellValue(row, colMap.comment),
    });
  }
  return parsed;
}
