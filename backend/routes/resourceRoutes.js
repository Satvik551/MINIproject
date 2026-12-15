const express = require('express');
const { Classroom, Laboratory } = require('../models');
const { optionalAuthenticate } = require('../middleware/auth');
const {
  checkResourceAvailability,
  listAvailabilityForWindow
} = require('../services/availabilityService');

const router = express.Router();

router.get('/classrooms', async (_req, res, next) => {
  try {
    const classrooms = await Classroom.find().sort({ roomCode: 1 }).lean();
    res.json({ count: classrooms.length, classrooms });
  } catch (error) {
    next(error);
  }
});

router.get('/laboratories', async (_req, res, next) => {
  try {
    const laboratories = await Laboratory.find()
      .populate('inChargeFacultyId', 'facultyId name email designation')
      .sort({ labCode: 1 })
      .lean();
    res.json({ count: laboratories.length, laboratories });
  } catch (error) {
    next(error);
  }
});

router.get('/availability', optionalAuthenticate, async (req, res, next) => {
  try {
    const {
      resourceType = 'CLASSROOM',
      resourceId,
      bookingDate,
      startTime,
      endTime
    } = req.query;

    if (!bookingDate || !startTime || !endTime) {
      return res
        .status(400)
        .json({ error: 'Query parameters bookingDate, startTime, and endTime are required.' });
    }

    const requesterRole = req.user ? req.user.role : 'FACULTY';

    if (resourceId) {
      const result = await checkResourceAvailability({
        resourceType,
        resourceId,
        bookingDate,
        startTime,
        endTime,
        requesterRole
      });
      return res.json(result);
    }

    const summary = await listAvailabilityForWindow({
      resourceType,
      bookingDate,
      startTime,
      endTime,
      requesterRole
    });
    return res.json(summary);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
