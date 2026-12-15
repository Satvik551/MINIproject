const mongoose = require('mongoose');
const {
  User,
  Student,
  Faculty,
  Classroom,
  Laboratory,
  Timetable,
  Booking,
  Notification,
  SystemLog
} = require('../models');
const {
  normalizeDateString,
  getDayOfWeek,
  parseTimeInterval
} = require('../utils/time');
const { createHttpError, resolveResource } = require('../services/availabilityService');
const { runInTransaction, overrideBookingByHOD } = require('../services/bookingService');

const resourceMutexMap = new Map();

async function withResourceLock(lockKey, work) {
  const prev = resourceMutexMap.get(lockKey) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  resourceMutexMap.set(lockKey, chained);

  await prev;
  try {
    return await work();
  } finally {
    release();
    if (resourceMutexMap.get(lockKey) === chained) {
      resourceMutexMap.delete(lockKey);
    }
  }
}

/**
 * DBMS-01: Atomicity (All-or-nothing booking updates: booking + resource allocation + activity log)
 */
async function executeAtomicBooking({
  bookingId,
  resourceId = 'ROOM-101',
  resourceType = 'CLASSROOM',
  bookingDate = '2026-12-28',
  startTime = '10:00',
  endTime = '11:00',
  userRole = 'FACULTY',
  facultyId = 'FAC002',
  purpose = 'Atomic DBMS Engine Booking',
  simulateFailureAtStep = null,
  isDemoData = true
} = {}) {
  // Validate consistency first
  const consistency = await validateConsistency(
    {
      resourceId,
      resourceType,
      bookingDate,
      startTime,
      endTime,
      userRole,
      facultyId
    },
    { strict: true }
  );

  const normalizedType = consistency.resolved.resourceType;
  const resource = consistency.resolved.resource;
  const faculty = consistency.resolved.faculty;
  const user = consistency.resolved.user;
  const normalizedDate = consistency.resolved.bookingDate;
  const dayOfWeek = consistency.resolved.dayOfWeek;
  const interval = consistency.resolved.interval;
  const ResourceModel = normalizedType === 'CLASSROOM' ? Classroom : Laboratory;
  const resourceModelName = normalizedType === 'CLASSROOM' ? 'Classroom' : 'Laboratory';
  const resourceCode = resource.roomCode || resource.labCode;
  const bookingCode = String(bookingId || `BK-${Date.now()}`).trim().toUpperCase();

  const initialAllocationCount = resource.activeAllocationCount || 0;

  try {
    const result = await runInTransaction(async (session) => {
      // Check timetable and active bookings inside atomic boundary
      const ttConflict = await Timetable.findOne({
        resourceType: normalizedType,
        resourceId: resource._id,
        dayOfWeek,
        isActive: true,
        startMinute: { $lt: interval.endMinute },
        endMinute: { $gt: interval.startMinute }
      }).session(session);

      if (ttConflict) {
        throw createHttpError(409, `${resourceCode} is occupied by official timetable slot ${ttConflict.slotCode}.`);
      }

      const activeOverlap = await Booking.findOne({
        resourceType: normalizedType,
        resourceId: resource._id,
        bookingDate: normalizedDate,
        status: { $in: ['APPROVED', 'PENDING'] },
        startMinute: { $lt: interval.endMinute },
        endMinute: { $gt: interval.startMinute }
      }).session(session);

      if (activeOverlap) {
        throw createHttpError(
          409,
          `${resourceCode} is already booked for the requested time interval (${activeOverlap.startTime}-${activeOverlap.endTime}).`
        );
      }

      // 1. Create booking record
      const [booking] = await Booking.create(
        [
          {
            bookingCode,
            resourceType: normalizedType,
            resourceId: resource._id,
            resourceModel: resourceModelName,
            resourceCode,
            bookingDate: normalizedDate,
            dayOfWeek,
            startTime: interval.startTime,
            endTime: interval.endTime,
            startMinute: interval.startMinute,
            endMinute: interval.endMinute,
            bookedByUserId: user._id,
            facultyId: faculty._id,
            bookedByRole: user.role,
            purpose,
            status: 'APPROVED',
            isDemoData
          }
        ],
        { session }
      );

      // 2. Update resource allocation metadata
      await ResourceModel.updateOne(
        { _id: resource._id },
        {
          $inc: { activeAllocationCount: 1 },
          $set: { lastBookingCode: booking.bookingCode, lastBookedAt: new Date() }
        },
        { session }
      );

      if (simulateFailureAtStep === 'ACTIVITY_LOG') {
        throw createHttpError(500, 'Simulated failure during activity recording; all partial updates aborted.');
      }

      // 3. Record booking activity
      const [activityLog] = await SystemLog.create(
        [
          {
            action: 'DBMS_ATOMIC_BOOKING',
            level: 'INFO',
            actorUserId: user._id,
            actorRole: user.role,
            entityType: 'Booking',
            entityId: booking._id,
            message: `Atomic booking ${booking.bookingCode} committed for ${resourceCode} (${interval.startTime}-${interval.endTime}).`,
            metadata: { bookingCode: booking.bookingCode, resourceCode, bookingDate: normalizedDate },
            isDemoData
          }
        ],
        { session }
      );

      await Notification.create(
        [
          {
            recipientUserId: user._id,
            recipientFacultyId: faculty._id,
            type: 'BOOKING_CONFIRMED',
            title: `Booking Confirmed: ${resourceCode}`,
            message: `Atomic booking ${booking.bookingCode} for ${resourceCode} on ${normalizedDate} (${interval.startTime}-${interval.endTime}) is APPROVED.`,
            relatedBookingId: booking._id,
            isDemoData
          }
        ],
        { session }
      );

      return { booking, activityLog };
    });

    const updatedResource = await ResourceModel.findById(resource._id).lean();
    return {
      featureId: 'DBMS-01',
      property: 'Atomicity',
      status: 'APPROVED',
      allOrNothingVerified: true,
      booking: result.booking,
      resourceAllocation: {
        resourceCode,
        previousAllocationCount: initialAllocationCount,
        currentAllocationCount: updatedResource.activeAllocationCount,
        lastBookingCode: updatedResource.lastBookingCode
      },
      activityLogId: result.activityLog._id
    };
  } catch (error) {
    if (error && error.code === 11000) {
      throw createHttpError(409, `${resourceCode} is already booked for the requested time interval.`);
    }
    throw error;
  }
}

/**
 * DBMS-02: Consistency (Validates roles, IDs, dates, intervals, capacity, timetable & 3 free rooms)
 */
async function validateConsistency(
  {
    resourceId,
    resourceType = 'CLASSROOM',
    bookingDate,
    startTime,
    endTime,
    userRole = 'FACULTY',
    facultyId = 'FAC002',
    studentUsn = null,
    bookingStatus = 'APPROVED',
    requiredCapacity = null
  } = {},
  { strict = false } = {}
) {
  const errors = [];
  const checks = [];

  // 1. User Role validation
  const normalizedRole = String(userRole || '').toUpperCase();
  const allowedBookingRoles = ['FACULTY', 'HOD', 'ADMIN'];
  if (!allowedBookingRoles.includes(normalizedRole)) {
    errors.push(`Invalid user role "${userRole}". Allowed booking roles: ${allowedBookingRoles.join(', ')}.`);
  } else {
    checks.push({ rule: 'VALID_USER_ROLE', status: 'PASS', value: normalizedRole });
  }

  // 2. Booking status enum validation
  const allowedStatuses = ['PENDING', 'APPROVED', 'OVERRIDDEN', 'CANCELLED', 'REJECTED'];
  const normalizedStatus = String(bookingStatus || 'APPROVED').toUpperCase();
  if (!allowedStatuses.includes(normalizedStatus)) {
    errors.push(`Invalid booking status "${bookingStatus}".`);
  } else {
    checks.push({ rule: 'VALID_BOOKING_STATUS', status: 'PASS', value: normalizedStatus });
  }

  // 3. Time interval validation (startTime must be strictly earlier than endTime)
  let interval = null;
  try {
    interval = parseTimeInterval(startTime, endTime);
    checks.push({
      rule: 'VALID_TIME_INTERVAL',
      status: 'PASS',
      value: `${interval.startTime}-${interval.endTime}`
    });
  } catch {
    errors.push('Invalid time interval. Start time must be earlier than end time.');
  }

  // 4. Booking date validation
  let normalizedDate = null;
  let dayOfWeek = null;
  try {
    normalizedDate = normalizeDateString(bookingDate);
    dayOfWeek = getDayOfWeek(normalizedDate);
    checks.push({ rule: 'VALID_BOOKING_DATE', status: 'PASS', value: `${normalizedDate} (${dayOfWeek})` });
  } catch (err) {
    errors.push(err.message);
  }

  // 5. Resource ID & capacity validation
  let resolvedResource = null;
  try {
    resolvedResource = await resolveResource(resourceType, resourceId);
    if (!resolvedResource.resource.isBookable || resolvedResource.resource.operationalStatus !== 'ACTIVE') {
      errors.push(
        `${resolvedResource.resourceType} "${resourceId}" is not available (${resolvedResource.resource.operationalStatus}).`
      );
    } else {
      checks.push({
        rule: 'VALID_RESOURCE_ID',
        status: 'PASS',
        value: resolvedResource.resource.roomCode || resolvedResource.resource.labCode
      });
    }

    if (requiredCapacity !== null && Number(requiredCapacity) > resolvedResource.resource.capacity) {
      errors.push(
        `Required capacity (${requiredCapacity}) exceeds resource capacity (${resolvedResource.resource.capacity}).`
      );
    } else {
      checks.push({
        rule: 'VALID_RESOURCE_CAPACITY',
        status: 'PASS',
        value: resolvedResource.resource.capacity
      });
    }
  } catch (err) {
    errors.push(err.message);
  }

  // 6. Faculty / Student ID validation
  let faculty = null;
  let user = null;
  if (facultyId) {
    faculty = await Faculty.findOne({ facultyId: String(facultyId).trim().toUpperCase() }).lean();
    if (!faculty) {
      errors.push(`Invalid faculty ID "${facultyId}".`);
    } else {
      user = await User.findById(faculty.userId).lean();
      if (!user) {
        errors.push(`No user account linked to faculty "${facultyId}".`);
      } else {
        checks.push({ rule: 'VALID_FACULTY_ID', status: 'PASS', value: faculty.facultyId });
      }
    }
  }

  if (studentUsn) {
    const student = await Student.findOne({ usn: String(studentUsn).trim().toUpperCase() }).lean();
    if (!student) {
      errors.push(`Invalid student USN "${studentUsn}".`);
    } else {
      checks.push({ rule: 'VALID_STUDENT_USN', status: 'PASS', value: student.usn });
    }
  }

  // 7. Initially free classrooms invariant check (must be exactly 3)
  const initialFreeCount = await Classroom.countDocuments({ isInitiallyFree: true });
  if (initialFreeCount !== 3) {
    errors.push(`Dataset consistency violation: expected 3 initially free classrooms, found ${initialFreeCount}.`);
  } else {
    checks.push({ rule: 'THREE_INITIALLY_FREE_CLASSROOMS', status: 'PASS', value: initialFreeCount });
  }

  // 8. Timetable conflict check
  if (resolvedResource && dayOfWeek && interval) {
    const ttConflict = await Timetable.findOne({
      resourceType: resolvedResource.resourceType,
      resourceId: resolvedResource.resource._id,
      dayOfWeek,
      isActive: true,
      startMinute: { $lt: interval.endMinute },
      endMinute: { $gt: interval.startMinute }
    }).lean();
    if (ttConflict) {
      errors.push(`Timetable consistency conflict: slot ${ttConflict.slotCode} occupies this window.`);
    } else {
      checks.push({ rule: 'VALID_TIMETABLE_NON_OVERLAP', status: 'PASS', value: 'No conflict' });
    }
  }

  if (strict && errors.length > 0) {
    const err = createHttpError(400, errors[0], { status: 'REJECTED', errors, checks });
    throw err;
  }

  return {
    featureId: 'DBMS-02',
    property: 'Consistency',
    status: errors.length === 0 ? 'VALID' : 'REJECTED',
    valid: errors.length === 0,
    message: errors.length === 0 ? 'All consistency rules passed.' : errors[0],
    errors,
    checks,
    resolved: {
      resourceType: resolvedResource?.resourceType || null,
      resource: resolvedResource?.resource || null,
      faculty,
      user,
      bookingDate: normalizedDate,
      dayOfWeek,
      interval
    }
  };
}

/**
 * DBMS-03: Isolation (Concurrent booking protection, atomic conflict check & HOD priority)
 */
async function executeIsolatedConcurrentBookings({
  resourceId = 'ROOM-101',
  resourceType = 'CLASSROOM',
  bookingDate = '2026-12-28',
  requests = []
} = {}) {
  if (!Array.isArray(requests) || requests.length === 0) {
    throw createHttpError(400, 'At least one request is required for isolation execution.');
  }

  const normalizedDate = normalizeDateString(bookingDate);
  const { resourceType: normalizedType, resource } = await resolveResource(resourceType, resourceId);
  const resourceCode = resource.roomCode || resource.labCode;
  const lockKey = `${normalizedType}:${resourceCode}:${normalizedDate}`;

  const results = await Promise.all(
    requests.map((req, idx) =>
      withResourceLock(lockKey, async () => {
        const requestLabel = req.requestId || `REQ-${idx + 1}`;
        const role = String(req.userRole || req.role || 'FACULTY').toUpperCase();
        const facId = req.facultyId || (role === 'HOD' ? 'FAC001' : 'FAC002');
        const purpose = req.purpose || `Isolation Test ${requestLabel}`;

        try {
          // If HOD sends allowOverrideIfFacultyBooked: true and an active faculty booking exists, follow HOD override rules
          if (role === 'HOD' && req.allowOverride === true) {
            const iv = parseTimeInterval(req.startTime, req.endTime);
            const existing = await Booking.findOne({
              resourceType: normalizedType,
              resourceId: resource._id,
              bookingDate: normalizedDate,
              status: { $in: ['APPROVED', 'PENDING'] },
              startMinute: { $lt: iv.endMinute },
              endMinute: { $gt: iv.startMinute }
            });

            if (existing && existing.bookedByRole === 'FACULTY') {
              const hodFac = await Faculty.findOne({ facultyId: facId, isHOD: true });
              const hodUser = await User.findById(hodFac.userId);
              const overrideRes = await overrideBookingByHOD({
                targetBookingId: existing._id,
                hodUser,
                hodFaculty: hodFac,
                purpose,
                reason: req.overrideReason || 'Concurrent HOD priority allocation',
                confirmOverride: true,
                isDemoData: true
              });
              return {
                requestId: requestLabel,
                userRole: role,
                startTime: req.startTime,
                endTime: req.endTime,
                status: 'APPROVED',
                action: 'HOD_OVERRIDE_APPROVED',
                bookingId: overrideRes.hodBooking._id,
                bookingCode: overrideRes.hodBooking.bookingCode,
                overriddenBookingCode: overrideRes.overriddenBooking.bookingCode
              };
            }
          }

          const atomicRes = await executeAtomicBooking({
            bookingId: req.bookingId || `ISOL-${Date.now()}-${idx + 1}`,
            resourceId: resourceCode,
            resourceType: normalizedType,
            bookingDate: normalizedDate,
            startTime: req.startTime,
            endTime: req.endTime,
            userRole: role,
            facultyId: facId,
            purpose,
            isDemoData: true
          });

          return {
            requestId: requestLabel,
            userRole: role,
            startTime: req.startTime,
            endTime: req.endTime,
            status: 'APPROVED',
            bookingId: atomicRes.booking._id,
            bookingCode: atomicRes.booking.bookingCode
          };
        } catch (err) {
          return {
            requestId: requestLabel,
            userRole: role,
            startTime: req.startTime,
            endTime: req.endTime,
            status: 'REJECTED',
            error: err.message
          };
        }
      })
    )
  );

  const overlappingApprovedInDb = await Booking.countDocuments({
    resourceType: normalizedType,
    resourceId: resource._id,
    bookingDate: normalizedDate,
    status: 'APPROVED'
  });

  return {
    featureId: 'DBMS-03',
    property: 'Isolation',
    resourceCode,
    bookingDate: normalizedDate,
    approvedCount: results.filter((r) => r.status === 'APPROVED').length,
    rejectedCount: results.filter((r) => r.status === 'REJECTED').length,
    overlappingApprovedInDb,
    results
  };
}

function extractPlanSummary(explainDoc) {
  const stats = explainDoc?.executionStats || {};
  const planner = explainDoc?.queryPlanner || {};
  const winningPlan = planner.winningPlan || {};

  function findStage(node) {
    if (!node || typeof node !== 'object') return 'UNKNOWN';
    if (
      node.stage === 'IXSCAN' ||
      node.stage === 'EXPRESS_IXSCAN' ||
      node.stage === 'COLLSCAN' ||
      node.stage === 'COUNT_SCAN'
    ) {
      return node.stage;
    }
    if (node.inputStage) return findStage(node.inputStage);
    if (Array.isArray(node.inputStages) && node.inputStages.length > 0) {
      return findStage(node.inputStages[0]);
    }
    return node.stage || 'UNKNOWN';
  }

  return {
    stage: findStage(winningPlan),
    executionTimeMillis: stats.executionTimeMillis ?? 0,
    totalKeysExamined: stats.totalKeysExamined ?? 0,
    totalDocsExamined: stats.totalDocsExamined ?? 0,
    nReturned: stats.nReturned ?? 0
  };
}

/**
 * DBMS-04: Indexing and Query Optimization (Indexes, Indexed vs Unindexed Explain Stats & Aggregation)
 */
async function runIndexingAndQueryOptimization({ resourceCode = 'ROOM-104', dayOfWeek = 'MONDAY' } = {}) {
  const code = String(resourceCode).trim().toUpperCase();
  const day = String(dayOfWeek).trim().toUpperCase();

  // 1. Retrieve index definitions across core collections
  const [userIndexes, studentIndexes, classroomIndexes, timetableIndexes, bookingIndexes] =
    await Promise.all([
      User.collection.indexes(),
      Student.collection.indexes(),
      Classroom.collection.indexes(),
      Timetable.collection.indexes(),
      Booking.collection.indexes()
    ]);

  // 2. Compare indexed query vs forced collection scan on timetables/classrooms
  const indexedQueryExplain = await Timetable.collection
    .find({ resourceCode: code, dayOfWeek: day })
    .explain('executionStats');

  const unindexedScanExplain = await Timetable.collection
    .find({ resourceCode: code, dayOfWeek: day })
    .hint({ $natural: 1 })
    .explain('executionStats');

  const indexedClassroomExplain = await Classroom.collection
    .find({ roomCode: code })
    .explain('executionStats');

  const indexedStats = extractPlanSummary(indexedQueryExplain);
  const unindexedStats = extractPlanSummary(unindexedScanExplain);
  const classroomLookupStats = extractPlanSummary(indexedClassroomExplain);

  // 3. Aggregation pipeline: timetable slot count grouped by dayOfWeek + booking counts by status
  const [timetableByDay, bookingsByStatus] = await Promise.all([
    Timetable.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$dayOfWeek', slotCount: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    Booking.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ])
  ]);

  return {
    featureId: 'DBMS-04',
    property: 'Indexing and Query Optimization',
    queryInput: { resourceCode: code, dayOfWeek: day },
    indexesSummary: {
      users: userIndexes.map((i) => i.name),
      students: studentIndexes.map((i) => i.name),
      classrooms: classroomIndexes.map((i) => i.name),
      timetables: timetableIndexes.map((i) => i.name),
      bookings: bookingIndexes.map((i) => i.name)
    },
    comparison: {
      indexedClassroomLookup: {
        executionMethod: 'Index Scan (idx_classrooms_room_code_unique)',
        ...classroomLookupStats
      },
      indexedTimetableQuery: {
        executionMethod: 'Planner Query Execution',
        ...indexedStats
      },
      forcedCollectionScan: {
        executionMethod: 'Forced Collection Scan ($natural: 1)',
        ...unindexedStats
      }
    },
    aggregations: {
      timetableByDay,
      bookingsByStatus
    }
  };
}

module.exports = {
  executeAtomicBooking,
  validateConsistency,
  executeIsolatedConcurrentBookings,
  runIndexingAndQueryOptimization
};
