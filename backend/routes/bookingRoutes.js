const express = require('express');
const { Booking, Notification, OverrideHistory } = require('../models');
const { authenticate, requireRoles } = require('../middleware/auth');
const { createBooking, overrideBookingByHOD } = require('../services/bookingService');

const router = express.Router();

router.get('/', authenticate, async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'FACULTY') {
      if (!req.faculty) return res.status(403).json({ error: 'Faculty profile is required.' });
      filter.facultyId = req.faculty._id;
    } else if (req.user.role === 'STUDENT') {
      filter.bookedByUserId = req.user._id;
    }
    if (req.query.bookingDate) filter.bookingDate = String(req.query.bookingDate).trim();
    if (req.query.status) filter.status = String(req.query.status).trim().toUpperCase();
    if (req.query.resourceType) {
      filter.resourceType = String(req.query.resourceType).trim().toUpperCase();
    }

    const bookings = await Booking.find(filter)
      .populate('facultyId', 'facultyId name email designation isHOD')
      .populate('bookedByUserId', 'name email role')
      .populate('resourceId')
      .sort({ bookingDate: 1, startMinute: 1, createdAt: -1 })
      .lean();

    return res.json({ count: bookings.length, bookings });
  } catch (error) {
    return next(error);
  }
});

router.post('/', authenticate, requireRoles('FACULTY', 'HOD', 'ADMIN'), async (req, res, next) => {
  try {
    const {
      resourceType,
      resourceId,
      bookingDate,
      startTime,
      endTime,
      purpose,
      divisionId,
      subjectId
    } = req.body || {};

    const booking = await createBooking({
      resourceType,
      resourceId,
      bookingDate,
      startTime,
      endTime,
      user: req.user,
      faculty: req.faculty,
      purpose,
      divisionId: divisionId || null,
      subjectId: subjectId || null
    });

    return res.status(201).json({
      message: booking.status === 'APPROVED' ? 'Booking automatically approved.' : 'Booking automatically rejected.',
      booking
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/:id/override', authenticate, requireRoles('HOD'), async (req, res, next) => {
  try {
    const { purpose, reason, confirmOverride } = req.body || {};
    const result = await overrideBookingByHOD({
      targetBookingId: req.params.id,
      hodUser: req.user,
      hodFaculty: req.faculty,
      purpose,
      reason,
      confirmOverride
    });

    return res.status(201).json({
      message: 'Faculty booking overridden by HOD.',
      ...result
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/notifications/my', authenticate, async (req, res, next) => {
  try {
    const notifications = await Notification.find({ recipientUserId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return res.json({ count: notifications.length, notifications });
  } catch (error) {
    return next(error);
  }
});

router.patch('/notifications/:id/read', authenticate, async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientUserId: req.user._id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    ).lean();

    if (!notification) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    return res.json({ notification });
  } catch (error) {
    return next(error);
  }
});

router.get('/overrides', authenticate, requireRoles('HOD', 'ADMIN'), async (_req, res, next) => {
  try {
    const overrides = await OverrideHistory.find()
      .populate('originalBookingId')
      .populate('newBookingId')
      .populate('overriddenByFacultyId', 'facultyId name email')
      .populate('affectedFacultyId', 'facultyId name email')
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ count: overrides.length, overrides });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
