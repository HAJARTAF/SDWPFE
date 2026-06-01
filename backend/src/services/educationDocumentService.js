/**
 * Student document center — merges professor/admin uploads and assignment attachments.
 */
import { EducationDocument } from "../models/EducationDocument.js";
import { EducationAssignment } from "../models/EducationAssignment.js";

export const DOCUMENT_CATEGORIES = [
  "course_materials",
  "td_exercises",
  "tp_resources",
  "assignments",
  "exam_resources",
  "administrative",
];

const CATEGORY_LABELS = {
  course_materials: "Course Materials",
  td_exercises: "TD Exercises",
  tp_resources: "TP Resources",
  assignments: "Assignments",
  exam_resources: "Exam Resources",
  administrative: "Administrative Documents",
};

const MIME_TO_FILE_TYPE = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "image/jpeg": "image",
  "image/png": "image",
  "image/gif": "image",
  "image/webp": "image",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
};

export function inferFileType(mimeType, fileName) {
  if (mimeType && MIME_TO_FILE_TYPE[mimeType]) return MIME_TO_FILE_TYPE[mimeType];
  const ext = (fileName || "").split(".").pop()?.toLowerCase();
  if (["pdf"].includes(ext)) return "pdf";
  if (["doc", "docx"].includes(ext)) return ext;
  if (["ppt", "pptx"].includes(ext)) return ext;
  if (["jpg", "jpeg", "png", "gif", "webp"].includes(ext)) return "image";
  if (["zip"].includes(ext)) return "zip";
  return "other";
}

export function normalizeCategory(raw, kind) {
  const v = String(raw || "").toLowerCase();
  if (DOCUMENT_CATEGORIES.includes(v)) return v;
  const legacy = {
    syllabus: "course_materials",
    slides: "course_materials",
    pdf: "course_materials",
    resource: "course_materials",
  };
  if (legacy[kind]) return legacy[kind];
  return "course_materials";
}

function withId(doc) {
  const id = doc._id != null ? String(doc._id) : doc.id;
  return { ...doc, id };
}

function formatDocumentRow(doc) {
  const fileName = doc.fileName || doc.title;
  const fileType = doc.fileType || inferFileType(doc.mimeType, fileName);
  const category = normalizeCategory(doc.category, doc.kind);
  return {
    ...withId(doc),
    fileName,
    fileType,
    category,
    categoryLabel: CATEGORY_LABELS[category] ?? category,
    uploadedAt: doc.createdAt,
    downloadUrl: doc.url || doc.dataUrl || null,
    previewable: Boolean(
      doc.url?.startsWith("data:") ||
        doc.dataUrl?.startsWith("data:") ||
        (doc.mimeType && /^image\//.test(doc.mimeType)) ||
        doc.mimeType === "application/pdf" ||
        fileType === "pdf" ||
        fileType === "image"
    ),
  };
}

/** Build unified document list for a student workspace. */
export async function buildStudentDocumentCenter(scope, { course, category, sort = "date_desc" } = {}) {
  const docFilter = {
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
    $or: [{ studentId: scope.studentId }, { studentId: null }],
  };
  if (course) docFilter.course = new RegExp(course, "i");
  if (category && DOCUMENT_CATEGORIES.includes(category)) docFilter.category = category;

  const [storedDocs, assignments] = await Promise.all([
    EducationDocument.find(docFilter).lean(),
    EducationAssignment.find({
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      studentId: scope.studentId,
    })
      .select("title course teacherName attachments classAssignmentId createdAt")
      .lean(),
  ]);

  const rows = storedDocs.map(formatDocumentRow);

  for (const a of assignments) {
    for (const att of a.attachments ?? []) {
      if (!att?.name) continue;
      rows.push(
        formatDocumentRow({
          _id: `assignment-${a._id}-${att.name}`,
          tenantId: scope.tenantId,
          workspaceId: scope.workspaceId,
          studentId: scope.studentId,
          title: att.name,
          fileName: att.name,
          course: a.course,
          category: "assignments",
          mimeType: att.mimeType,
          url: att.url,
          size: att.size,
          uploadedBy: a.teacherName ?? "Professor",
          uploadedByRole: "teacher",
          assignmentId: a._id,
          classAssignmentId: a.classAssignmentId,
          createdAt: a.createdAt,
        })
      );
    }
  }

  let filtered = rows;
  if (category) {
    filtered = filtered.filter((d) => d.category === category);
  }

  const sorters = {
    date_desc: (a, b) => new Date(b.uploadedAt || 0) - new Date(a.uploadedAt || 0),
    date_asc: (a, b) => new Date(a.uploadedAt || 0) - new Date(b.uploadedAt || 0),
    title: (a, b) => a.title.localeCompare(b.title),
    subject: (a, b) => (a.course || "").localeCompare(b.course || ""),
  };
  filtered.sort(sorters[sort] ?? sorters.date_desc);

  const byCategory = {};
  for (const cat of DOCUMENT_CATEGORIES) {
    byCategory[cat] = filtered.filter((d) => d.category === cat).length;
  }

  const subjects = [...new Set(filtered.map((d) => d.course).filter(Boolean))].sort();

  return {
    documents: filtered,
    recent: filtered.slice(0, 8),
    subjects,
    byCategory,
    categoryLabels: CATEGORY_LABELS,
  };
}
