const express = require('express');
const bcrypt = require('bcryptjs');
const {
  User,
  Student,
  Faculty,
  Classroom,
  Laboratory,
  Division,
  Booking,
  OverrideHistory,
  SystemLog
} = require('../models');
const { authenticate, requireRoles } = require('../middleware/auth');

const router = express.Router();

// All admin monitoring & management endpoints require ADMIN (or HOD read-only for monitoring where appropriate)
router.use(authenticate);

/**
 * Admin Overview Dashboard metrics (students, faculty, HODs, rooms, labs, bookings, overrides, logs, engine runs)
 */
router.get('/overview', requireRoles('ADMIN', 'HOD'), async (_req, res, next) => {
  try {
    const [
      studentCount,
      facultyCount,
      hodCount,
      classroomCount,
      initiallyFreeCount,
      laboratoryCount,
      bookingStats,
      overrideCount,
      recentOverrides,
      recentLogs,
      engineExecutions
    ] = await Promise.all([
      Student.countDocuments(),
      Faculty.countDocuments(),
      Faculty.countDocuments({ isHOD: true }),
      Classroom.countDocuments(),
      Classroom.countDocuments({ isInitiallyFree: true }),
      Laboratory.countDocuments(),
      Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      OverrideHistory.countDocuments(),
      OverrideHistory.find()
        .populate('originalBookingId', 'bookingCode status')
        .populate('newBookingId', 'bookingCode status')
        .populate('overriddenByFacultyId', 'facultyId name email')
        .populate('affectedFacultyId', 'facultyId name email')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      SystemLog.find().sort({ createdAt: -1 }).limit(30).lean(),
      SystemLog.find({ action: { $regex: /^ENGINE_TEST_EXECUTION/ } })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
    ]);

    const statusCounts = {
      APPROVED: 0,
      OVERRIDDEN: 0,
      PENDING: 0,
      CANCELLED: 0,
      REJECTED: 0
    };
    for (const row of bookingStats) {
      statusCounts[row._id] = row.count;
    }

    res.json({
      counts: {
        students: studentCount,
        faculty: facultyCount,
        hodAccounts: hodCount,
        classrooms: classroomCount,
        initiallyFreeClassrooms: initiallyFreeCount,
        laboratories: laboratoryCount,
        totalBookings: Object.values(statusCounts).reduce((a, b) => a + b, 0),
        bookingStatusBreakdown: statusCounts,
        overridesTotal: overrideCount
      },
      recentOverrides,
      recentLogs,
      engineExecutions
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Dedicated HOD Override Monitoring endpoint (Read-Only for Admin & HOD)
 */
router.get('/overrides', requireRoles('ADMIN', 'HOD'), async (_req, res, next) => {
  try {
    const overrides = await OverrideHistory.find()
      .populate('originalBookingId', 'bookingCode status purpose')
      .populate('newBookingId', 'bookingCode status purpose')
      .populate('overriddenByFacultyId', 'facultyId name email designation')
      .populate('affectedFacultyId', 'facultyId name email designation')
      .sort({ createdAt: -1 })
      .lean();

    const formatted = overrides.map((ov) => ({
      id: ov._id,
      facultyName: ov.affectedFacultyId?.name || 'Unknown Faculty',
      facultyId: ov.affectedFacultyId?.facultyId || '',
      hodName: ov.overriddenByFacultyId?.name || 'HOD',
      hodId: ov.overriddenByFacultyId?.facultyId || '',
      resource: ov.resourceCode,
      resourceType: ov.resourceType,
      bookingDate: ov.bookingDate,
      timeInterval: `${ov.startTime} - ${ov.endTime}`,
      overrideReason: ov.reason,
      originalBookingCode: ov.originalBookingId?.bookingCode || '',
      originalBookingStatus: ov.originalBookingId?.status || 'OVERRIDDEN',
      newBookingCode: ov.newBookingId?.bookingCode || '',
      newBookingStatus: ov.newBookingId?.status || 'APPROVED',
      overrideTimestamp: ov.createdAt
    }));

    res.json({ count: formatted.length, readOnly: true, overrides: formatted });
  } catch (error) {
    next(error);
  }
});

/**
 * System Activity Logs (Admin & HOD read-only)
 */
router.get('/logs', requireRoles('ADMIN', 'HOD'), async (_req, res, next) => {
  try {
    const logs = await SystemLog.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json({ count: logs.length, logs });
  } catch (error) {
    next(error);
  }
});

/**
 * Admin Management CRUD: Students, Faculty, Classrooms, Laboratories (ADMIN only)
 */
router.post('/students', requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const { usn, name, email, rollNumber } = req.body || {};
    if (!usn || !name || !email) {
      return res.status(400).json({ error: 'usn, name, and email are required.' });
    }
    const division = await Division.findOne({ divisionCode: 'CSE-5A' });
    if (!division) {
      return res.status(404).json({ error: 'CSE-5A division not found.' });
    }
    const student = await Student.create({
      usn: String(usn).trim().toUpperCase(),
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      department: 'CSE',
      semester: 5,
      semesterLabel: '5th Semester',
      divisionId: division._id,
      rollNumber: Number(rollNumber) || (await Student.countDocuments()) + 1
    });
    return res.status(201).json({ student });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'Student with this USN already exists.' });
    }
    return next(error);
  }
});

router.post('/faculty', requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const { facultyId, name, email, designation, specialization, phone, isHOD = false } = req.body || {};
    if (!facultyId || !name || !email || !designation) {
      return res.status(400).json({ error: 'facultyId, name, email, and designation are required.' });
    }
    const normalizedFacId = String(facultyId).trim().toUpperCase();
    const normalizedEmail = String(email).trim().toLowerCase();
    const passwordHash = await bcrypt.hash('RoomSync@Demo123', 10);

    const faculty = await Faculty.create({
      facultyId: normalizedFacId,
      name: String(name).trim(),
      email: normalizedEmail,
      department: 'CSE',
      designation: String(designation).trim(),
      specialization: String(specialization || '').trim(),
      phone: String(phone || '').trim(),
      isHOD: Boolean(isHOD)
    });

    const user = await User.create({
      name: faculty.name,
      email: normalizedEmail,
      passwordHash,
      role: isHOD ? 'HOD' : 'FACULTY',
      department: 'CSE',
      facultyRef: faculty._id
    });

    faculty.userId = user._id;
    await faculty.save();

    return res.status(201).json({ faculty });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'Faculty ID or email already exists.' });
    }
    return next(error);
  }
});

router.post('/classrooms', requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const { roomCode, roomNumber, name, capacity, building, floor, facilities = [] } = req.body || {};
    if (!roomCode || !roomNumber || !name) {
      return res.status(400).json({ error: 'roomCode, roomNumber, and name are required.' });
    }
    const classroom = await Classroom.create({
      roomCode: String(roomCode).trim().toUpperCase(),
      roomNumber: String(roomNumber).trim(),
      name: String(name).trim(),
      capacity: Number(capacity) || 60,
      building: String(building || 'Academic Block A').trim(),
      floor: floor === undefined ? 1 : Number(floor),
      facilities: Array.isArray(facilities) ? facilities : [],
      department: 'CSE',
      operationalStatus: 'ACTIVE',
      isBookable: true,
      isInitiallyFree: false
    });
    return res.status(201).json({ classroom });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'Classroom code or number already exists.' });
    return next(error);
  }
});

router.post('/laboratories', requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const { labCode, labNumber, name, capacity, workstations, building, floor, softwareStack = [] } = req.body || {};
    if (!labCode || !labNumber || !name) {
      return res.status(400).json({ error: 'labCode, labNumber, and name are required.' });
    }
    const laboratory = await Laboratory.create({
      labCode: String(labCode).trim().toUpperCase(),
      labNumber: String(labNumber).trim(),
      name: String(name).trim(),
      capacity: Number(capacity) || 30,
      workstations: Number(workstations) || Number(capacity) || 30,
      building: String(building || 'CS Lab Block').trim(),
      floor: floor === undefined ? 2 : Number(floor),
      softwareStack: Array.isArray(softwareStack) ? softwareStack : [],
      department: 'CSE',
      operationalStatus: 'ACTIVE',
      isBookable: true
    });
    return res.status(201).json({ laboratory });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'Laboratory code or number already exists.' });
    return next(error);
  }
});

router.patch('/classrooms/:id', requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const { operationalStatus, isBookable, unavailableReason, capacity } = req.body || {};
    const update = {};
    if (operationalStatus !== undefined) update.operationalStatus = operationalStatus;
    if (isBookable !== undefined) update.isBookable = Boolean(isBookable);
    if (unavailableReason !== undefined) update.unavailableReason = unavailableReason;
    if (capacity !== undefined) update.capacity = Number(capacity);

    const classroom = await Classroom.findByIdAndUpdate(req.params.id, { $set: update }, { new: true, runValidators: true });
    if (!classroom) return res.status(404).json({ error: 'Classroom not found.' });
    return res.json({ classroom });
  } catch (error) {
    return next(error);
  }
});

router.patch('/laboratories/:id', requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const { operationalStatus, isBookable, unavailableReason, capacity } = req.body || {};
    const update = {};
    if (operationalStatus !== undefined) update.operationalStatus = operationalStatus;
    if (isBookable !== undefined) update.isBookable = Boolean(isBookable);
    if (unavailableReason !== undefined) update.unavailableReason = unavailableReason;
    if (capacity !== undefined) update.capacity = Number(capacity);

    const laboratory = await Laboratory.findByIdAndUpdate(req.params.id, { $set: update }, { new: true, runValidators: true });
    if (!laboratory) return res.status(404).json({ error: 'Laboratory not found.' });
    return res.json({ laboratory });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
