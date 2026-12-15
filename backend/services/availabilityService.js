const { Classroom, Laboratory, Timetable, Booking } = require('../models');
const {
  normalizeDateString,
  getDayOfWeek,
  parseTimeInterval,
  buildDateTime
} = require('../utils/time');

function createHttpError(statusCode, message, details = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.details = details;
  return err;
}

/**
 * Resolves a classroom or laboratory by ObjectId or code.
 */
async function resolveResource(resourceType, resourceIdentifier) {
  const normalizedType = String(resourceType || '').toUpperCase();
  if (normalizedType !== 'CLASSROOM' && normalizedType !== 'LABORATORY') {
    throw createHttpError(400, 'resourceType must be CLASSROOM or LABORATORY.');
  }

  const Model = normalizedType === 'CLASSROOM' ? Classroom : Laboratory;
  const codeField = normalizedType === 'CLASSROOM' ? 'roomCode' : 'labCode';

  let resource = null;
  if (String(resourceIdentifier).match(/^[0-9a-fA-F]{24}$/)) {
    resource = await Model.findById(resourceIdentifier).lean();
  }
  if (!resource) {
    resource = await Model.findOne({
      [codeField]: String(resourceIdentifier).trim().toUpperCase()
    }).lean();
  }

  if (!resource) {
    throw createHttpError(404, `${normalizedType} "${resourceIdentifier}" not found.`);
  }

  return { resourceType: normalizedType, resource };
}

/**
 * Checks dynamic availability for a specific classroom/laboratory, date, and time window.
 */
async function checkResourceAvailability({
  resourceType,
  resourceId,
  bookingDate,
  startTime,
  endTime,
  requesterRole = 'FACULTY'
}) {
  const { resourceType: normalizedType, resource } = await resolveResource(resourceType, resourceId);
  const normalizedDate = normalizeDateString(bookingDate);
  const dayOfWeek = getDayOfWeek(normalizedDate);
  const interval = parseTimeInterval(startTime, endTime);

  // 1. Check physical/configuration status first (never treat unbooked inactive/reserved rooms as free)
  if (!resource.isBookable || resource.operationalStatus !== 'ACTIVE') {
    return {
      resourceType: normalizedType,
      resource,
      bookingDate: normalizedDate,
      dayOfWeek,
      startTime: interval.startTime,
      endTime: interval.endTime,
      available: false,
      availabilityStatus: resource.operationalStatus,
      reason:
        resource.unavailableReason ||
        `Resource is marked ${resource.operationalStatus} in configuration.`,
      canOverride: false,
      overrideRequiresConfirmation: false,
      overrideBlockedReason: 'Unavailable or configuration-locked resources cannot be booked or overridden.',
      timetableConflict: null,
      existingBooking: null
    };
  }

  // 2. Check official timetable overlap
  const timetableConflict = await Timetable.findOne({
    resourceType: normalizedType,
    resourceId: resource._id,
    dayOfWeek,
    isActive: true,
    startMinute: { $lt: interval.endMinute },
    endMinute: { $gt: interval.startMinute }
  })
    .populate('subjectId', 'subjectCode name shortName')
    .populate('facultyId', 'facultyId name email designation')
    .populate('divisionId', 'divisionCode name department semesterLabel')
    .lean();

  if (timetableConflict) {
    return {
      resourceType: normalizedType,
      resource,
      bookingDate: normalizedDate,
      dayOfWeek,
      startTime: interval.startTime,
      endTime: interval.endTime,
      available: false,
      availabilityStatus: 'TIMETABLE_OCCUPIED',
      reason: `Occupied by official timetable class (${timetableConflict.subjectId?.subjectCode || timetableConflict.slotCode}).`,
      canOverride: false,
      overrideRequiresConfirmation: false,
      overrideBlockedReason: 'Official timetable classes cannot be overridden.',
      timetableConflict,
      existingBooking: null
    };
  }

  // 3. Check active booking overlap
  const existingBooking = await Booking.findOne({
    resourceType: normalizedType,
    resourceId: resource._id,
    bookingDate: normalizedDate,
    status: { $in: ['APPROVED', 'PENDING'] },
    startMinute: { $lt: interval.endMinute },
    endMinute: { $gt: interval.startMinute }
  })
    .populate('facultyId', 'facultyId name email department designation isHOD phone')
    .populate('bookedByUserId', 'name email role')
    .populate('divisionId', 'divisionCode name')
    .populate('subjectId', 'subjectCode name')
    .lean();

  if (existingBooking) {
    const startDateTime = buildDateTime(normalizedDate, existingBooking.startTime);
    const hasStarted = new Date() >= startDateTime;
    const isHodBooking = existingBooking.bookedByRole === 'HOD';
    const isRequesterHod = String(requesterRole).toUpperCase() === 'HOD';

    let canOverride = false;
    let overrideBlockedReason = null;

    if (!isRequesterHod) {
      overrideBlockedReason = 'Only the HOD can override an existing faculty booking.';
    } else if (isHodBooking) {
      overrideBlockedReason = 'Existing HOD bookings cannot be overridden.';
    } else if (hasStarted) {
      overrideBlockedReason = 'Bookings that have already started cannot be overridden.';
    } else {
      canOverride = true;
    }

    return {
      resourceType: normalizedType,
      resource,
      bookingDate: normalizedDate,
      dayOfWeek,
      startTime: interval.startTime,
      endTime: interval.endTime,
      available: false,
      availabilityStatus: 'BOOKED',
      reason: `Booked by ${existingBooking.facultyId?.name || 'Faculty'} (${existingBooking.bookedByRole}) from ${existingBooking.startTime} to ${existingBooking.endTime}.`,
      canOverride,
      overrideRequiresConfirmation: canOverride,
      overrideBlockedReason,
      timetableConflict: null,
      existingBooking
    };
  }

  // 4. Resource is free for this date and slot
  return {
    resourceType: normalizedType,
    resource,
    bookingDate: normalizedDate,
    dayOfWeek,
    startTime: interval.startTime,
    endTime: interval.endTime,
    available: true,
    availabilityStatus: 'FREE',
    reason: 'Resource is free and available for booking.',
    canOverride: false,
    overrideRequiresConfirmation: false,
    overrideBlockedReason: null,
    timetableConflict: null,
    existingBooking: null
  };
}

/**
 * Lists dynamic availability for all classrooms or laboratories for a date and time interval.
 */
async function listAvailabilityForWindow({
  resourceType = 'CLASSROOM',
  bookingDate,
  startTime,
  endTime,
  requesterRole = 'FACULTY'
}) {
  const normalizedType = String(resourceType).toUpperCase();
  const Model = normalizedType === 'LABORATORY' ? Laboratory : Classroom;
  const sortField = normalizedType === 'LABORATORY' ? { labCode: 1 } : { roomCode: 1 };

  const resources = await Model.find().sort(sortField).lean();
  const results = [];

  for (const resItem of resources) {
    const availability = await checkResourceAvailability({
      resourceType: normalizedType,
      resourceId: resItem._id,
      bookingDate,
      startTime,
      endTime,
      requesterRole
    });
    results.push(availability);
  }

  const freeResources = results.filter((item) => item.available);
  return {
    resourceType: normalizedType,
    bookingDate: normalizeDateString(bookingDate),
    startTime,
    endTime,
    totalCount: results.length,
    freeCount: freeResources.length,
    occupiedOrUnavailableCount: results.length - freeResources.length,
    resources: results
  };
}

module.exports = {
  createHttpError,
  resolveResource,
  checkResourceAvailability,
  listAvailabilityForWindow
};
