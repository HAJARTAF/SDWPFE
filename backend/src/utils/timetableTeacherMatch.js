export function normalizeCourseKey(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

/** Whether a timetable slot belongs to this teacher (assigned courses + name + exam responsibility). */
export function slotMatchesTeacher(
  slot,
  teachingCourses,
  canManageAll,
  teacherName,
  teacherUserId,
) {
  if (canManageAll || teachingCourses === null) return true;

  if (
    teacherUserId &&
    slot.teacherUserId &&
    String(slot.teacherUserId) === String(teacherUserId)
  ) {
    return true;
  }

  const prof = normalizeCourseKey(slot.professorName);
  const name = normalizeCourseKey(teacherName);
  if (prof && name && (prof.includes(name) || name.includes(prof))) return true;

  // No course filter yet — show the class timetable instead of an empty dashboard
  if (!teachingCourses?.length) return true;

  const courseSet = new Set(teachingCourses.map((c) => normalizeCourseKey(c)));
  const subject = normalizeCourseKey(slot.subject || slot.title);

  if (subject && courseSet.has(subject)) return true;
  for (const c of courseSet) {
    if (c && subject && (subject.includes(c) || c.includes(subject))) return true;
  }
  return false;
}

/** Match for admin professor view — only sessions tied to this teacher, never the whole class grid. */
export function slotMatchesTeacherStrict(slot, teachingCourses, teacherName, teacherUserId) {
  if (
    teacherUserId &&
    slot.teacherUserId &&
    String(slot.teacherUserId) === String(teacherUserId)
  ) {
    return true;
  }

  const prof = normalizeCourseKey(slot.professorName);
  const name = normalizeCourseKey(teacherName);
  if (prof && name && (prof.includes(name) || name.includes(prof))) return true;

  if (!teachingCourses?.length) return false;

  return slotMatchesTeacher(slot, teachingCourses, false, teacherName, teacherUserId);
}

export function filterTimetableForTeacher(
  slots,
  teachingCourses,
  canManageAll,
  teacherName,
  teacherUserId,
) {
  return slots.filter((s) =>
    slotMatchesTeacher(s, teachingCourses, canManageAll, teacherName, teacherUserId),
  );
}
