/**
 * Remove auto-seeded education demo content from MongoDB.
 * Keeps user-created workspaces, members, and real uploads.
 *
 * Usage (from repo root):
 *   npm run purge:education-demo
 */
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../.env") });

const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { Workspace } = await import("../src/models/Workspace.js");
const { EducationAssignment } = await import("../src/models/EducationAssignment.js");
const { ClassAssignment } = await import("../src/models/ClassAssignment.js");
const { ClassExam } = await import("../src/models/ClassExam.js");
const { EducationExam } = await import("../src/models/EducationExam.js");
const { EducationGrade } = await import("../src/models/EducationGrade.js");
const { EducationDocument } = await import("../src/models/EducationDocument.js");
const { EducationAnnouncement } = await import("../src/models/EducationAnnouncement.js");
const { StudentNotification } = await import("../src/models/StudentNotification.js");
const { ParentNotification } = await import("../src/models/ParentNotification.js");
const { ParentStudentRelation } = await import("../src/models/ParentStudentRelation.js");
const { StudentEvent } = await import("../src/models/StudentEvent.js");
const { WorkspaceEvent } = await import("../src/models/WorkspaceEvent.js");

const DEMO_PROFESSORS = ["Prof. Frikha", "Prof. Belaid", "Prof. Gharbi", "Administration"];

const DEMO_SCHEDULE_SIGNATURE = [
  { day: "mon", startTime: "08:00", subject: "Algorithms", professorName: "Prof. Frikha" },
  { day: "mon", startTime: "10:15", subject: "Algorithms", professorName: "Prof. Frikha" },
  { day: "tue", startTime: "09:00", subject: "Databases", professorName: "Prof. Belaid" },
  { day: "wed", startTime: "14:00", subject: "Web Development", professorName: "Prof. Gharbi" },
];

const DEMO_TITLE_PATTERNS = [
  /Algorithms · Homework #5/i,
  /Web Lab 6/i,
  /Databases project phase 2/i,
  /Algorithms midterm/i,
  /Quiz 3 · Databases/i,
  /Web Development · Lab/i,
];

function scheduleMatchesDemo(schedule) {
  if (!Array.isArray(schedule) || schedule.length < DEMO_SCHEDULE_SIGNATURE.length) return false;
  return DEMO_SCHEDULE_SIGNATURE.every((sig) =>
    schedule.some(
      (s) =>
        s.day === sig.day &&
        String(s.startTime ?? "").startsWith(sig.startTime) &&
        s.subject === sig.subject &&
        s.professorName === sig.professorName,
    ),
  );
}

async function purgeDemoSchedule() {
  const workspaces = await Workspace.find({ schedule: { $exists: true, $ne: [] } }).lean();
  let cleared = 0;
  for (const ws of workspaces) {
    if (!scheduleMatchesDemo(ws.schedule)) continue;
    await Workspace.updateOne({ _id: ws._id }, { $set: { schedule: [] } });
    cleared += 1;
  }
  return cleared;
}

async function deleteByDemoTitle(Model, titleFields = [], nameFields = []) {
  const or = [];
  for (const field of titleFields) {
    for (const re of DEMO_TITLE_PATTERNS) {
      or.push({ [field]: { $regex: re.source, $options: "i" } });
    }
  }
  for (const field of nameFields) {
    for (const name of DEMO_PROFESSORS) {
      or.push({ [field]: name });
    }
  }
  if (!or.length) return 0;
  const result = await Model.deleteMany({ $or: or });
  return result.deletedCount ?? 0;
}

async function main() {
  await connectDB();
  console.log("[purge-education-demo] Starting…");

  const scheduleWorkspaces = await purgeDemoSchedule();
  console.log(`  Cleared demo timetable on ${scheduleWorkspaces} workspace(s)`);

  const parentLinks = await ParentStudentRelation.deleteMany({
    contactEmail: "parent@example.com",
  });
  console.log(`  Removed ${parentLinks.deletedCount ?? 0} demo parent link(s)`);

  const counts = {
    classAssignments: await deleteByDemoTitle(ClassAssignment, ["title", "description"]),
    classExams: await deleteByDemoTitle(ClassExam, ["title"]),
    educationAssignments: await deleteByDemoTitle(EducationAssignment, ["title"], ["teacherName"]),
    educationExams: await deleteByDemoTitle(EducationExam, ["title"]),
    grades: await deleteByDemoTitle(EducationGrade, ["title"]),
    documents: await deleteByDemoTitle(EducationDocument, ["title"]),
    announcements: await deleteByDemoTitle(EducationAnnouncement, ["title"]),
    studentNotifications: await deleteByDemoTitle(StudentNotification, ["title", "body"]),
    parentNotifications: await deleteByDemoTitle(ParentNotification, ["title", "body"]),
    studentEvents: await deleteByDemoTitle(StudentEvent, ["title"]),
    workspaceEvents: await deleteByDemoTitle(WorkspaceEvent, ["title", "description"]),
  };

  for (const [key, n] of Object.entries(counts)) {
    if (n) console.log(`  Deleted ${n} demo ${key}`);
  }

  console.log("[purge-education-demo] Done.");
  await disconnectDB();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
