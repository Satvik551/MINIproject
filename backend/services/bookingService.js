const mongoose = require('mongoose');
const crypto = require('crypto');
const {
  Booking,
  Classroom,
  Laboratory,
  Timetable,
  Notification,
  OverrideHistory,
  SystemLog
} = require('../models');
const {
  normalizeDateString,
  getDayOfWeek,
  parseTimeInterval,
  buildDateTime
} = require('../utils/time');
const { createHttpError, resolveResource } = require('./availabilityService');
const { sendBookingEmails, sendHodTakeoverEmail } = require('./emailService');

function generateBookingCode(prefix = 'BKG') {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${Date.now()}-${suffix}`;
}

/**
 * Executes an async operation inside a MongoDB multi-document transaction.
 */
async function runInTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

async function persistRejectedAttempt({ resourceType, resourceId, resource, bookingDate, startTime, endTime, purpose, user, faculty, reason, isDemoData }) {
  const normalizedType = ['CLASSROOM', 'LABORATORY'].includes(String(resourceType || '').toUpperCase())
    ? String(resourceType).toUpperCase()
    : undefined;
  const resourceCode = resource?.roomCode || resource?.labCode || String(resourceId || 'UNKNOWN').trim().slice(0, 80).toUpperCase();
  const booking = await runInTransaction(async (session) => {
    const [created] = await Booking.create([{
      bookingCode: generateBookingCode('BKG'),
      resourceType: normalizedType,
      resourceId: resource?._id || undefined,
      resourceModel: resource ? (normalizedType === 'CLASSROOM' ? 'Classroom' : 'Laboratory') : undefined,
      resourceCode: resourceCode || 'UNKNOWN',
      bookingDate: String(bookingDate || 'INVALID').slice(0, 40),
      dayOfWeek: null,
      startTime: String(startTime || 'INVALID').slice(0, 24),
      endTime: String(endTime || 'INVALID').slice(0, 24),
      startMinute: null,
      endMinute: null,
      bookedByUserId: user._id,
      facultyId: faculty._id,
      bookedByRole: ['HOD', 'ADMIN'].includes(user.role) ? user.role : 'FACULTY',
      purpose: String(purpose || '').trim().slice(0, 500),
      status: 'REJECTED',
      rejectionReason: reason,
      isDemoData
    }], { session });
    await Notification.create([{
      recipientUserId: user._id,
      recipientFacultyId: faculty._id,
      type: 'BOOKING_REJECTED',
      title: `Booking Request Rejected: ${resourceCode || 'Unknown Resource'}`,
      message: `Your booking request was rejected. Reason: ${reason}`,
      relatedBookingId: created._id,
      isDemoData
    }], { session });
    await SystemLog.create([{
      action: 'BOOKING_AUTO_REJECTED', level: 'WARN', actorUserId: user._id,
      actorRole: ['HOD', 'ADMIN'].includes(user.role) ? user.role : 'FACULTY',
      entityType: 'Booking', entityId: created._id,
      message: `Booking request from ${faculty.name} was rejected: ${reason}`,
      metadata: { bookingCode: created.bookingCode, resourceCode, rejectionReason: reason },
      isDemoData
    }], { session });
    return created;
  });

  try {
    await deliverBookingEmails(booking._id);
    return (await Booking.findById(booking._id).lean()) || booking;
  } catch (error) {
    console.error(`RoomSync rejected booking notification failed for ${booking.bookingCode}: ${error.message}`);
    return booking;
  }
}

/**
 * Creates and decides a booking atomically. First committed request wins a slot;
 * existing approved bookings are never displaced by this automatic workflow.
 */
async function createBooking({
  resourceType,
  resourceId,
  bookingDate,
  startTime,
  endTime,
  user,
  faculty,
  purpose,
  divisionId = null,
  subjectId = null,
  isDemoData = false
}) {
  if (!user || !faculty) throw createHttpError(400, 'Authenticated user and linked faculty profile are required.');

  let resource;
  let resourceFailure = '';
  let normalizedType = String(resourceType || '').toUpperCase();
  if (!['CLASSROOM', 'LABORATORY'].includes(normalizedType)) {
    resourceFailure = 'resourceType must be CLASSROOM or LABORATORY.';
  } else {
    try {
      const resolved = await resolveResource(normalizedType, resourceId);
      normalizedType = resolved.resourceType;
      resource = resolved.resource;
    } catch (error) {
      if ([400, 404].includes(error.statusCode)) resourceFailure = error.message;
      else throw error;
    }
  }

  let normalizedDate;
  let dateFailure = '';
  try { normalizedDate = normalizeDateString(bookingDate); } catch (error) { dateFailure = error.message; }
  let dayOfWeek;
  let interval;
  let timeFailure = '';
  if (normalizedDate) dayOfWeek = getDayOfWeek(normalizedDate);
  try { interval = parseTimeInterval(startTime, endTime); } catch (error) { timeFailure = error.message; }
  if (!dateFailure && !timeFailure && buildDateTime(normalizedDate, interval.startTime) <= new Date()) {
    dateFailure = 'Booking date and start time must be in the future.';
  }
  const validationFailure = resourceFailure || dateFailure || timeFailure || (!purpose || !String(purpose).trim() ? 'Booking purpose is required.' : '');
  if (validationFailure) {
    return persistRejectedAttempt({
      resourceType: normalizedType, resourceId, resource, bookingDate: normalizedDate || bookingDate,
      startTime: interval?.startTime || startTime, endTime: interval?.endTime || endTime,
      purpose, user, faculty, reason: validationFailure, isDemoData
    });
  }

  const resourceModel = normalizedType === 'CLASSROOM' ? 'Classroom' : 'Laboratory';
  const resourceCode = resource.roomCode || resource.labCode;
  const bookedByRole = ['HOD', 'ADMIN'].includes(user.role) ? user.role : 'FACULTY';
  const ResourceModel = normalizedType === 'CLASSROOM' ? Classroom : Laboratory;

  try {
    let conflictDetails = null;
    const booking = await runInTransaction(async (session) => {
      // Touch the resource record first. Concurrent transactions for the same
      // resource serialize here, so the later transaction rechecks conflicts.
      await ResourceModel.updateOne({ _id: resource._id }, { $inc: { bookingLockVersion: 1 } }, { session });
      const currentResource = await ResourceModel.findById(resource._id).session(session).lean();

      let rejectionReason = null;
      if (!currentResource?.isBookable || currentResource.operationalStatus !== 'ACTIVE') {
        rejectionReason = currentResource?.unavailableReason || `${normalizedType} ${resourceCode} is not bookable (${currentResource?.operationalStatus || 'UNAVAILABLE'}).`;
      }

      const timetableConflict = !rejectionReason && await Timetable.findOne({
        resourceType: normalizedType, resourceId: resource._id, dayOfWeek, isActive: true,
        startMinute: { $lt: interval.endMinute }, endMinute: { $gt: interval.startMinute }
      }).session(session);
      if (timetableConflict) rejectionReason = `Conflicts with official timetable slot ${timetableConflict.slotCode}.`;

      const overlappingBooking = await Booking.findOne({
        resourceType: normalizedType, resourceId: resource._id, bookingDate: normalizedDate,
        status: { $in: ['APPROVED', 'PENDING'] },
        startMinute: { $lt: interval.endMinute }, endMinute: { $gt: interval.startMinute }
      }).populate('facultyId', 'facultyId name email designation').session(session);
      if (!rejectionReason && overlappingBooking) {
        rejectionReason = `Booking conflict: ${resourceCode} is already booked on ${normalizedDate} from ${overlappingBooking.startTime} to ${overlappingBooking.endTime}.`;
        conflictDetails = {
          bookingCode: overlappingBooking.bookingCode,
          facultyName: overlappingBooking.facultyId?.name || 'Faculty',
          facultyEmail: overlappingBooking.facultyId?.email || '',
          facultyId: overlappingBooking.facultyId?.facultyId || '',
          bookedByRole: overlappingBooking.bookedByRole,
          bookingDate: overlappingBooking.bookingDate,
          startTime: overlappingBooking.startTime,
          endTime: overlappingBooking.endTime,
          purpose: overlappingBooking.purpose,
          resourceCode: overlappingBooking.resourceCode
        };
      }

      const [created] = await Booking.create([{
        bookingCode: generateBookingCode('BKG'),
        resourceType: normalizedType, resourceId: resource._id, resourceModel, resourceCode,
        bookingDate: normalizedDate, dayOfWeek,
        startTime: interval.startTime, endTime: interval.endTime,
        startMinute: interval.startMinute, endMinute: interval.endMinute,
        bookedByUserId: user._id, facultyId: faculty._id, bookedByRole,
        divisionId, subjectId, purpose: String(purpose).trim(),
        status: rejectionReason ? 'REJECTED' : 'APPROVED', rejectionReason, isDemoData
      }], { session });

      if (!rejectionReason) {
        await ResourceModel.updateOne({ _id: resource._id }, {
          $inc: { activeAllocationCount: 1 },
          $set: { lastBookingCode: created.bookingCode, lastBookedAt: new Date() }
        }, { session });
      }

      await Notification.create([{
        recipientUserId: user._id, recipientFacultyId: faculty._id,
        type: rejectionReason ? 'BOOKING_REJECTED' : 'BOOKING_CONFIRMED',
        title: `${rejectionReason ? 'Booking Rejected' : 'Booking Confirmed'}: ${resourceCode}`,
        message: rejectionReason
          ? `Your booking request for ${resourceCode} on ${normalizedDate} (${interval.startTime} - ${interval.endTime}) was REJECTED. Reason: ${rejectionReason}`
          : `Your ${normalizedType.toLowerCase()} booking for ${resourceCode} on ${normalizedDate} (${interval.startTime} - ${interval.endTime}) is APPROVED.`,
        relatedBookingId: created._id, isDemoData
      }], { session });

      await SystemLog.create([{
        action: rejectionReason ? 'BOOKING_AUTO_REJECTED' : 'BOOKING_AUTO_APPROVED',
        level: rejectionReason ? 'WARN' : 'INFO', actorUserId: user._id, actorRole: bookedByRole,
        entityType: 'Booking', entityId: created._id,
        message: rejectionReason
          ? `${bookedByRole} ${faculty.name} booking for ${resourceCode} was rejected: ${rejectionReason}`
          : `${bookedByRole} ${faculty.name} booked ${resourceCode} on ${normalizedDate} (${interval.startTime}-${interval.endTime}).`,
        metadata: { bookingCode: created.bookingCode, resourceType: normalizedType, resourceCode, bookingDate: normalizedDate, rejectionReason },
        isDemoData
      }], { session });
      return created;
    });

    // Notify only after MongoDB has committed the final decision.
    try {
      await deliverBookingEmails(booking._id);
    } catch (deliveryError) {
      console.error(`RoomSync email delivery tracking failed for ${booking.bookingCode}: ${deliveryError.message}`);
    }
    try {
      const finalBooking = (await Booking.findById(booking._id).lean()) || booking;
      if (conflictDetails) finalBooking.conflictDetails = conflictDetails;
      return finalBooking;
    } catch {
      return booking;
    }
  } catch (error) {
    if (error && error.code === 11000) {
      throw createHttpError(
        409,
        `Duplicate booking prevented by database constraint for ${resourceCode} on ${normalizedDate} (${interval.startTime} - ${interval.endTime}).`
      );
    }
    throw error;
  }
}

async function deliverBookingEmails(bookingId) {
  const claimed = await Booking.findOneAndUpdate(
    { _id: bookingId, emailNotificationStatus: 'PENDING' },
    { $set: { emailNotificationStatus: 'SENDING', emailNotificationUpdatedAt: new Date() } },
    { new: true }
  )
    .populate('facultyId', 'facultyId name email designation')
    .populate('resourceId')
    .lean();
  if (!claimed) return;

  if (!process.env.SMTP_EMAIL || !process.env.SMTP_APP_PASSWORD) {
    await Booking.updateOne({ _id: bookingId, emailNotificationStatus: 'SENDING' }, {
      $set: { emailNotificationStatus: 'NOT_CONFIGURED', emailNotificationUpdatedAt: new Date() }
    });
    return;
  }

  const details = {
    ...claimed,
    resourceName: claimed.resourceId?.name || claimed.resourceCode,
    resourceNumber: claimed.resourceId?.roomNumber || claimed.resourceId?.labNumber || ''
  };
  try {
    await sendBookingEmails(details);
    await Booking.updateOne({ _id: bookingId, emailNotificationStatus: 'SENDING' }, {
      $set: { emailNotificationStatus: 'SENT', emailNotificationError: null, emailNotificationUpdatedAt: new Date() }
    });
  } catch (error) {
    await Booking.updateOne({ _id: bookingId, emailNotificationStatus: 'SENDING' }, {
      $set: {
        emailNotificationStatus: 'FAILED',
        emailNotificationError: String(error.message || 'Email delivery failed').slice(0, 500),
        emailNotificationUpdatedAt: new Date()
      }
    });
    console.error(`RoomSync email delivery failed for ${claimed.bookingCode}: ${error.message}`);
  }
}

async function deliverPendingBookingEmails() {
  if (!process.env.SMTP_EMAIL || !process.env.SMTP_APP_PASSWORD) return;
  const pending = await Booking.find({ emailNotificationStatus: 'PENDING' }).select('_id').lean();
  for (const item of pending) await deliverBookingEmails(item._id);
  const recentUnconfigured = await Booking.updateMany(
    { emailNotificationStatus: 'NOT_CONFIGURED', createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    { $set: { emailNotificationStatus: 'PENDING' } }
  );
  if (recentUnconfigured.modifiedCount > 0) {
    const recentPending = await Booking.find({
      emailNotificationStatus: 'PENDING',
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    }).select('_id').lean();
    for (const item of recentPending) await deliverBookingEmails(item._id);
  }
  await Booking.updateMany(
    { status: 'OVERRIDDEN', overrideEmailNotificationStatus: 'NOT_CONFIGURED', overriddenAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    { $set: { overrideEmailNotificationStatus: 'PENDING' } }
  );
  const pendingOverrides = await Booking.find({ overrideEmailNotificationStatus: 'PENDING' }).select('_id').lean();
  for (const item of pendingOverrides) await deliverHodOverrideEmail(item._id);
}

async function deliverHodOverrideEmail(originalBookingId) {
  const claimed = await Booking.findOneAndUpdate(
    { _id: originalBookingId, status: 'OVERRIDDEN', overrideEmailNotificationStatus: 'PENDING' },
    { $set: { overrideEmailNotificationStatus: 'SENDING' } },
    { new: true }
  ).populate('facultyId', 'facultyId name email').populate('resourceId').lean();
  if (!claimed) return;

  if (!process.env.SMTP_EMAIL || !process.env.SMTP_APP_PASSWORD) {
    await Booking.updateOne({ _id: originalBookingId, overrideEmailNotificationStatus: 'SENDING' }, {
      $set: { overrideEmailNotificationStatus: 'NOT_CONFIGURED' }
    });
    return;
  }

  try {
    const hodBooking = await Booking.findOne({ overridesBookingId: originalBookingId, status: 'APPROVED' })
      .populate('facultyId', 'facultyId name email').lean();
    if (!hodBooking) throw new Error('Approved HOD replacement booking was not found.');
    await sendHodTakeoverEmail({
      recipient: claimed.facultyId?.email,
      originalBooking: {
        ...claimed,
        resourceName: claimed.resourceId?.name || claimed.resourceCode,
        resourceNumber: claimed.resourceId?.roomNumber || claimed.resourceId?.labNumber || ''
      },
      hodBooking,
      reason: claimed.overrideReason || 'HOD priority academic scheduling requirement'
    });
    await Booking.updateOne({ _id: originalBookingId, overrideEmailNotificationStatus: 'SENDING' }, {
      $set: { overrideEmailNotificationStatus: 'SENT', overrideEmailNotificationError: null }
    });
  } catch (error) {
    await Booking.updateOne({ _id: originalBookingId, overrideEmailNotificationStatus: 'SENDING' }, {
      $set: {
        overrideEmailNotificationStatus: 'FAILED',
        overrideEmailNotificationError: String(error.message || 'Email delivery failed').slice(0, 500)
      }
    });
    console.error(`RoomSync HOD takeover email failed for ${claimed.bookingCode}: ${error.message}`);
  }
}

/**
 * Executes an HOD override of a faculty booking inside a MongoDB transaction.
 * Preserves both the OVERRIDDEN faculty booking and the new APPROVED HOD booking.
 */
async function overrideBookingByHOD({
  targetBookingId,
  hodUser,
  hodFaculty,
  purpose,
  reason,
  confirmOverride,
  isDemoData = false
}) {
  if (!hodUser || hodUser.role !== 'HOD' || !hodFaculty || !hodFaculty.isHOD) {
    throw createHttpError(403, 'Only an authorized HOD can override a faculty booking.');
  }

  const existingPreview = await Booking.findById(targetBookingId)
    .populate('facultyId', 'facultyId name email designation department')
    .populate('bookedByUserId', 'name email role')
    .lean();

  if (!existingPreview) {
    throw createHttpError(404, `Booking "${targetBookingId}" not found.`);
  }

  if (confirmOverride !== true) {
    throw createHttpError(400, 'HOD override requires explicit confirmation (confirmOverride: true).', {
      requiresConfirmation: true,
      existingBooking: existingPreview
    });
  }

  const overrideReason = String(reason || '').trim() || 'HOD priority academic scheduling requirement';
  const hodPurpose = String(purpose || '').trim() || overrideReason;

  const result = await runInTransaction(async (session) => {
    let targetBooking = await Booking.findById(targetBookingId).session(session);
    if (!targetBooking) throw createHttpError(404, `Booking "${targetBookingId}" not found.`);
    if (!['APPROVED', 'PENDING'].includes(targetBooking.status)) {
      throw createHttpError(409, `Cannot override booking ${targetBooking.bookingCode} because its status is ${targetBooking.status}.`);
    }
    if (!targetBooking.resourceId) throw createHttpError(409, 'This booking has no valid room or laboratory to override.');

    const ResourceModel = targetBooking.resourceType === 'CLASSROOM' ? Classroom : Laboratory;
    await ResourceModel.updateOne(
      { _id: targetBooking.resourceId },
      { $inc: { bookingLockVersion: 1 } },
      { session }
    );
    targetBooking = await Booking.findById(targetBookingId).session(session);
    if (!targetBooking) {
      throw createHttpError(404, `Booking "${targetBookingId}" not found.`);
    }

    if (!['APPROVED', 'PENDING'].includes(targetBooking.status)) {
      throw createHttpError(
        409,
        `Cannot override booking ${targetBooking.bookingCode} because its status is ${targetBooking.status}.`
      );
    }

    if (targetBooking.bookedByRole === 'HOD') {
      throw createHttpError(409, 'Existing HOD bookings cannot be overridden.');
    }

    const startDateTime = buildDateTime(targetBooking.bookingDate, targetBooking.startTime);
    if (new Date() >= startDateTime) {
      throw createHttpError(409, 'Cannot override a booking that has already started.');
    }

    // Never override if an official timetable class exists in this slot
    const timetableConflict = await Timetable.findOne({
      resourceType: targetBooking.resourceType,
      resourceId: targetBooking.resourceId,
      dayOfWeek: targetBooking.dayOfWeek,
      isActive: true,
      startMinute: { $lt: targetBooking.endMinute },
      endMinute: { $gt: targetBooking.startMinute }
    }).session(session);

    if (timetableConflict) {
      throw createHttpError(409, 'Cannot override official timetable classes.');
    }

    // 1. Mark faculty booking as OVERRIDDEN (preserving record)
    targetBooking.status = 'OVERRIDDEN';
    targetBooking.overriddenByUserId = hodUser._id;
    targetBooking.overriddenAt = new Date();
    targetBooking.overrideReason = overrideReason;
    targetBooking.overrideEmailNotificationStatus = 'PENDING';
    await targetBooking.save({ session });

    // 2. Create HOD booking as APPROVED
    const [hodBooking] = await Booking.create(
      [
        {
          bookingCode: generateBookingCode('HOD'),
          resourceType: targetBooking.resourceType,
          resourceId: targetBooking.resourceId,
          resourceModel: targetBooking.resourceModel,
          resourceCode: targetBooking.resourceCode,
          bookingDate: targetBooking.bookingDate,
          dayOfWeek: targetBooking.dayOfWeek,
          startTime: targetBooking.startTime,
          endTime: targetBooking.endTime,
          startMinute: targetBooking.startMinute,
          endMinute: targetBooking.endMinute,
          bookedByUserId: hodUser._id,
          facultyId: hodFaculty._id,
          bookedByRole: 'HOD',
          divisionId: targetBooking.divisionId,
          subjectId: targetBooking.subjectId,
          purpose: hodPurpose,
          status: 'APPROVED',
          overridesBookingId: targetBooking._id,
          isDemoData
        }
      ],
      { session }
    );

    // 3. Create audit record in overridehistories
    const [overrideHistory] = await OverrideHistory.create(
      [
        {
          originalBookingId: targetBooking._id,
          newBookingId: hodBooking._id,
          overriddenByUserId: hodUser._id,
          overriddenByFacultyId: hodFaculty._id,
          affectedUserId: targetBooking.bookedByUserId,
          affectedFacultyId: targetBooking.facultyId,
          resourceType: targetBooking.resourceType,
          resourceId: targetBooking.resourceId,
          resourceCode: targetBooking.resourceCode,
          bookingDate: targetBooking.bookingDate,
          startTime: targetBooking.startTime,
          endTime: targetBooking.endTime,
          reason: overrideReason,
          isDemoData
        }
      ],
      { session }
    );

    // 4. Notify the affected faculty member
    const [notification] = await Notification.create(
      [
        {
          recipientUserId: targetBooking.bookedByUserId,
          recipientFacultyId: targetBooking.facultyId,
          type: 'BOOKING_OVERRIDDEN',
          title: `Booking Overridden by HOD: ${targetBooking.resourceCode}`,
          message: `Your booking (${targetBooking.bookingCode}) for ${targetBooking.resourceCode} on ${targetBooking.bookingDate} (${targetBooking.startTime} - ${targetBooking.endTime}) was overridden by HOD ${hodFaculty.name}. Reason: ${overrideReason}`,
          relatedBookingId: targetBooking._id,
          isDemoData
        }
      ],
      { session }
    );

    // 5. Log override action
    await SystemLog.create(
      [
        {
          action: 'HOD_BOOKING_OVERRIDE',
          level: 'WARN',
          actorUserId: hodUser._id,
          actorRole: 'HOD',
          entityType: 'Booking',
          entityId: hodBooking._id,
          message: `HOD ${hodFaculty.name} overrode booking ${targetBooking.bookingCode} with ${hodBooking.bookingCode}.`,
          metadata: {
            originalBookingId: targetBooking._id,
            newBookingId: hodBooking._id,
            resourceCode: targetBooking.resourceCode,
            bookingDate: targetBooking.bookingDate,
            startTime: targetBooking.startTime,
            endTime: targetBooking.endTime
          },
          isDemoData
        }
      ],
      { session }
    );

    return {
      overriddenBooking: targetBooking,
      hodBooking,
      overrideHistory,
      notification
    };
  });
  try { await deliverBookingEmails(result.hodBooking._id); } catch (error) {
    console.error(`RoomSync HOD confirmation email tracking failed: ${error.message}`);
  }
  try { await deliverHodOverrideEmail(result.overriddenBooking._id); } catch (error) {
    console.error(`RoomSync HOD takeover email tracking failed: ${error.message}`);
  }
  const refreshedOverriddenBooking = await Booking.findById(result.overriddenBooking._id).lean().catch(() => null);
  return {
    ...result,
    overriddenBooking: refreshedOverriddenBooking || result.overriddenBooking
  };
}

module.exports = {
  runInTransaction,
  createBooking,
  overrideBookingByHOD,
  deliverPendingBookingEmails
};
