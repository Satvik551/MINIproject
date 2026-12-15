const express = require('express');
const { Division, Student, Faculty, Subject, Timetable, Classroom, Laboratory } = require('../models');

const router = express.Router();

router.get('/overview', async (_req, res, next) => {
  try {
    const division = await Division.findOne({ divisionCode: 'CSE-5A' })
      .populate('classAdvisorId', 'facultyId name email designation')
      .populate('primaryClassroomId', 'roomCode roomNumber name')
      .lean();

    const [
      studentCount,
      facultyCount,
      classroomCount,
      initiallyFreeClassrooms,
      laboratoryCount,
      subjectCount,
      timetableCount
    ] = await Promise.all([
      Student.countDocuments(),
      Faculty.countDocuments(),
      Classroom.countDocuments(),
      Classroom.countDocuments({ isInitiallyFree: true }),
      Laboratory.countDocuments(),
      Subject.countDocuments(),
      Timetable.countDocuments()
    ]);

    return res.json({
      division,
      counts: {
        students: studentCount,
        faculty: facultyCount,
        classrooms: classroomCount,
        initiallyFreeClassrooms,
        laboratories: laboratoryCount,
        subjects: subjectCount,
        timetableSlots: timetableCount
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/students', async (_req, res, next) => {
  try {
    const students = await Student.find()
      .populate('divisionId', 'divisionCode name department semesterLabel')
      .sort({ rollNumber: 1 })
      .lean();
    return res.json({ count: students.length, students });
  } catch (error) {
    return next(error);
  }
});

router.get('/faculty', async (_req, res, next) => {
  try {
    const faculty = await Faculty.find().sort({ facultyId: 1 }).lean();
    return res.json({ count: faculty.length, faculty });
  } catch (error) {
    return next(error);
  }
});

router.get('/timetable', async (req, res, next) => {
  try {
    const filter = { isActive: true };
    if (req.query.dayOfWeek) filter.dayOfWeek = String(req.query.dayOfWeek).toUpperCase();

    const timetable = await Timetable.find(filter)
      .populate('divisionId', 'divisionCode name department semesterLabel')
      .populate('subjectId', 'subjectCode name shortName type')
      .populate('facultyId', 'facultyId name email')
      .sort({ dayOfWeek: 1, startMinute: 1 })
      .lean();

    return res.json({ count: timetable.length, timetable });
  } catch (error) {
    return next(error);
  }
});

router.get('/subjects', async (_req, res, next) => {
  try {
    const subjects = await Subject.find()
      .populate('facultyId', 'facultyId name email designation')
      .populate('divisionId', 'divisionCode name department semesterLabel')
      .sort({ subjectCode: 1 })
      .lean();
    return res.json({ count: subjects.length, subjects });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
