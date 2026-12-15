const path = require('path');
const assert = require('assert');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('../config/db');
const {
  User,
  Student,
  Faculty,
  Classroom,
  Laboratory,
  Division,
  Subject,
  Timetable,
  Booking,
  Notification,
  OverrideHistory,
  SystemLog
} = require('../models');
const { seedDatabase } = require('../services/seedService');
const {
  checkResourceAvailability,
  listAvailabilityForWindow
} = require('../services/availabilityService');
const { createBooking, overrideBookingByHOD } = require('../services/bookingService');

const EXPECTED_COLLECTIONS = [
  'users',
  'students',
  'faculty',
  'classrooms',
  'laboratories',
  'divisions',
  'subjects',
  'timetables',
  'bookings',
  'notifications',
  'overridehistories',
  'systemlogs'
];

function getNextMondayDateString() {
  const date = new Date();
  const day = date.getDay(); // 0 = Sun, 1 = Mon
  const daysUntilNextMonday = ((8 - day) % 7) || 7;
  date.setDate(date.getDate() + daysUntilNextMonday + 7); // 2 weeks ahead Monday
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

async function runTests() {
  const results = [];
  const createdBookingIds = [];
  const createdNotificationIds = [];
  const createdOverrideIds = [];
  const createdLogIds = [];
  const testRunTag = Date.now();
  const futureMonday = getNextMondayDateString();

  async function recordCase(id, name, fn) {
    try {
      const detail = await fn();
      console.log(`[PASS] ${id}: ${name}${detail ? ` -> ${detail}` : ''}`);
      results.push({ id, name, status: 'PASS', detail: detail || '' });
    } catch (error) {
      console.error(`[FAIL] ${id}: ${name} -> ${error.message}`);
      results.push({ id, name, status: 'FAIL', detail: error.message });
      throw error;
    }
  }

  try {
    // DB-01: Connect to the existing MongoDB Atlas cluster
    await recordCase('DB-01', 'Connect to the existing MongoDB Atlas cluster', async () => {
      await connectDB();
      assert.strictEqual(mongoose.connection.readyState, 1, 'Mongoose connection must be ready');
      const ping = await mongoose.connection.db.admin().ping();
      assert.strictEqual(ping.ok, 1, 'Atlas admin ping must succeed');
      return 'Connected and pinged Atlas cluster';
    });

    // Seed idempotently first so dataset & collections are ready
    await seedDatabase();

    // DB-02: Verify roomsync database access & 12 collections
    await recordCase('DB-02', 'Verify roomsync database access', async () => {
      assert.strictEqual(
        mongoose.connection.name,
        process.env.DB_NAME || 'roomsync',
        'Connected database name must be roomsync'
      );
      const collections = await mongoose.connection.db.listCollections().toArray();
      const names = collections.map((c) => c.name);
      for (const expected of EXPECTED_COLLECTIONS) {
        assert.ok(names.includes(expected), `Missing collection: ${expected}`);
      }
      return `Verified database "${mongoose.connection.name}" with all ${EXPECTED_COLLECTIONS.length} collections`;
    });

    const division = await Division.findOne({ divisionCode: 'CSE-5A' });
    assert.ok(division, 'CSE-5A division must exist');

    // DB-03: Create and retrieve student records
    await recordCase('DB-03', 'Create and retrieve student records', async () => {
      const testUsn = `1CR24CST${String(testRunTag).slice(-4)}`;
      const created = await Student.create({
        usn: testUsn,
        name: 'Test Student DB-03',
        email: `test.student.${testRunTag}@roomsync.demo`,
        department: 'CSE',
        semester: 5,
        semesterLabel: '5th Semester',
        divisionId: division._id,
        rollNumber: 999,
        isDemoData: true
      });
      const fetched = await Student.findOne({ usn: testUsn }).lean();
      assert.ok(fetched, 'Created student must be retrievable');
      assert.strictEqual(fetched.name, 'Test Student DB-03');
      await Student.deleteOne({ _id: created._id });
      return `Created & retrieved USN ${testUsn}`;
    });

    // DB-04: Create and retrieve faculty records
    await recordCase('DB-04', 'Create and retrieve faculty records', async () => {
      const testFacId = `FACT${String(testRunTag).slice(-4)}`;
      const created = await Faculty.create({
        facultyId: testFacId,
        name: 'Test Faculty DB-04',
        email: `test.faculty.${testRunTag}@roomsync.demo`,
        department: 'CSE',
        designation: 'Assistant Professor',
        isHOD: false,
        isDemoData: true
      });
      const fetched = await Faculty.findOne({ facultyId: testFacId }).lean();
      assert.ok(fetched, 'Created faculty must be retrievable');
      assert.strictEqual(fetched.name, 'Test Faculty DB-04');
      await Faculty.deleteOne({ _id: created._id });
      return `Created & retrieved Faculty ID ${testFacId}`;
    });

    // DB-05: Verify exactly three initially free classrooms
    await recordCase('DB-05', 'Verify exactly three initially free classrooms', async () => {
      const availability = await listAvailabilityForWindow({
        resourceType: 'CLASSROOM',
        bookingDate: futureMonday,
        startTime: '10:00',
        endTime: '11:00',
        requesterRole: 'FACULTY'
      });
      const freeCodes = availability.resources
        .filter((r) => r.available)
        .map((r) => r.resource.roomCode)
        .sort();
      assert.strictEqual(availability.totalCount, 10, 'Expected 10 total classrooms');
      assert.strictEqual(availability.freeCount, 3, 'Expected exactly 3 free classrooms');
      assert.deepStrictEqual(freeCodes, ['ROOM-101', 'ROOM-102', 'ROOM-103']);
      return `Free classrooms (${futureMonday} 10:00-11:00): ${freeCodes.join(', ')}`;
    });

    const facultyA = await Faculty.findOne({ facultyId: 'FAC002' });
    const facultyUserA = await User.findById(facultyA.userId);
    const hodFaculty = await Faculty.findOne({ facultyId: 'FAC001', isHOD: true });
    const hodUser = await User.findById(hodFaculty.userId);

    // DB-06: Verify classroom booking persistence
    let facultyClassroomBooking;
    await recordCase('DB-06', 'Verify classroom booking persistence', async () => {
      facultyClassroomBooking = await createBooking({
        resourceType: 'CLASSROOM',
        resourceId: 'ROOM-101',
        bookingDate: futureMonday,
        startTime: '10:00',
        endTime: '11:00',
        user: facultyUserA,
        faculty: facultyA,
        purpose: 'DB-06 Extra Remedial Lecture',
        divisionId: division._id,
        isDemoData: true
      });
      createdBookingIds.push(facultyClassroomBooking._id);

      const persisted = await Booking.findById(facultyClassroomBooking._id).lean();
      assert.ok(persisted, 'Classroom booking must persist');
      assert.strictEqual(persisted.status, 'APPROVED');
      assert.strictEqual(persisted.resourceCode, 'ROOM-101');
      return `Persisted booking ${persisted.bookingCode} for ROOM-101`;
    });

    // DB-07: Verify laboratory booking persistence
    let labBooking;
    await recordCase('DB-07', 'Verify laboratory booking persistence', async () => {
      labBooking = await createBooking({
        resourceType: 'LABORATORY',
        resourceId: 'LAB-203',
        bookingDate: futureMonday,
        startTime: '10:00',
        endTime: '11:00',
        user: facultyUserA,
        faculty: facultyA,
        purpose: 'DB-07 Linux Kernel Workshop',
        divisionId: division._id,
        isDemoData: true
      });
      createdBookingIds.push(labBooking._id);

      const persisted = await Booking.findById(labBooking._id).lean();
      assert.ok(persisted, 'Laboratory booking must persist');
      assert.strictEqual(persisted.status, 'APPROVED');
      assert.strictEqual(persisted.resourceCode, 'LAB-203');
      return `Persisted booking ${persisted.bookingCode} for LAB-203`;
    });

    // DB-08: Verify HOD override transaction
    await recordCase('DB-08', 'Verify HOD override transaction', async () => {
      // Step 1: HOD searches ROOM-101 for the same slot
      const hodCheck = await checkResourceAvailability({
        resourceType: 'CLASSROOM',
        resourceId: 'ROOM-101',
        bookingDate: futureMonday,
        startTime: '10:00',
        endTime: '11:00',
        requesterRole: 'HOD'
      });
      assert.strictEqual(hodCheck.available, false);
      assert.strictEqual(hodCheck.canOverride, true);
      assert.strictEqual(hodCheck.overrideRequiresConfirmation, true);
      assert.ok(hodCheck.existingBooking.facultyId.name, 'Faculty details must be displayed');

      // Step 2: Unconfirmed override must ask for confirmation
      await assert.rejects(
        () =>
          overrideBookingByHOD({
            targetBookingId: facultyClassroomBooking._id,
            hodUser,
            hodFaculty,
            purpose: 'DB-08 HOD Priority Review',
            reason: 'Urgent Accreditation Review',
            confirmOverride: false,
            isDemoData: true
          }),
        (err) => err.statusCode === 400 && err.details?.requiresConfirmation === true
      );

      // Step 3: Confirmed override runs MongoDB transaction
      const overrideRes = await overrideBookingByHOD({
        targetBookingId: facultyClassroomBooking._id,
        hodUser,
        hodFaculty,
        purpose: 'DB-08 HOD Priority Review',
        reason: 'Urgent Accreditation Review',
        confirmOverride: true,
        isDemoData: true
      });

      createdBookingIds.push(overrideRes.hodBooking._id);
      createdNotificationIds.push(overrideRes.notification._id);
      createdOverrideIds.push(overrideRes.overrideHistory._id);

      const oldBooking = await Booking.findById(facultyClassroomBooking._id).lean();
      const newBooking = await Booking.findById(overrideRes.hodBooking._id).lean();
      assert.strictEqual(oldBooking.status, 'OVERRIDDEN', 'Faculty booking must be OVERRIDDEN');
      assert.strictEqual(newBooking.status, 'APPROVED', 'HOD booking must be APPROVED');
      assert.strictEqual(newBooking.bookedByRole, 'HOD');

      // Verify HOD booking itself cannot be overridden
      const secondHodCheck = await checkResourceAvailability({
        resourceType: 'CLASSROOM',
        resourceId: 'ROOM-101',
        bookingDate: futureMonday,
        startTime: '10:00',
        endTime: '11:00',
        requesterRole: 'HOD'
      });
      assert.strictEqual(secondHodCheck.canOverride, false, 'HOD bookings cannot be overridden');

      // Verify official timetable class (ROOM-104) cannot be overridden
      const timetableCheck = await checkResourceAvailability({
        resourceType: 'CLASSROOM',
        resourceId: 'ROOM-104',
        bookingDate: futureMonday,
        startTime: '10:00',
        endTime: '11:00',
        requesterRole: 'HOD'
      });
      assert.strictEqual(timetableCheck.availabilityStatus, 'TIMETABLE_OCCUPIED');
      assert.strictEqual(timetableCheck.canOverride, false);

      return `Overrode ${oldBooking.bookingCode} -> ${newBooking.bookingCode} with notification & audit`;
    });

    // DB-09: Verify booking conflict prevention
    await recordCase('DB-09', 'Verify booking conflict prevention', async () => {
      // Exact overlap on LAB-203 (10:00-11:00)
      await assert.rejects(
        () =>
          createBooking({
            resourceType: 'LABORATORY',
            resourceId: 'LAB-203',
            bookingDate: futureMonday,
            startTime: '10:00',
            endTime: '11:00',
            user: facultyUserA,
            faculty: facultyA,
            purpose: 'DB-09 Duplicate Slot Attempt',
            isDemoData: true
          }),
        (err) => err.statusCode === 409
      );

      // Partial overlap on LAB-203 (10:30-11:30)
      await assert.rejects(
        () =>
          createBooking({
            resourceType: 'LABORATORY',
            resourceId: 'LAB-203',
            bookingDate: futureMonday,
            startTime: '10:30',
            endTime: '11:30',
            user: facultyUserA,
            faculty: facultyA,
            purpose: 'DB-09 Partial Overlap Attempt',
            isDemoData: true
          }),
        (err) => err.statusCode === 409
      );

      return 'Rejected exact and partial overlapping bookings with 409 Conflict';
    });

    // DB-10: Verify duplicate seed prevention
    await recordCase('DB-10', 'Verify duplicate seed prevention', async () => {
      const bookingsBefore = await Booking.countDocuments();
      const firstSeed = await seedDatabase();
      const secondSeed = await seedDatabase();
      const bookingsAfter = await Booking.countDocuments();

      assert.deepStrictEqual(firstSeed.counts, secondSeed.counts, 'Seed counts must remain identical');
      assert.strictEqual(firstSeed.counts.students, 50);
      assert.strictEqual(firstSeed.counts.faculty, 10);
      assert.strictEqual(firstSeed.counts.classrooms, 10);
      assert.strictEqual(firstSeed.counts.initiallyFreeClassrooms, 3);
      assert.strictEqual(firstSeed.counts.laboratories, 5);
      assert.strictEqual(firstSeed.counts.divisions, 1);
      assert.strictEqual(firstSeed.counts.subjects, 8);
      assert.strictEqual(bookingsBefore, bookingsAfter, 'Existing bookings must be preserved');
      return 'Re-seeding produced 0 duplicates and preserved booking history';
    });

    console.log('\nAll 10 database tests (DB-01 through DB-10) passed.');
  } finally {
    // Clean up only the transient test records created during this test run
    if (createdBookingIds.length > 0) {
      await Notification.deleteMany({ relatedBookingId: { $in: createdBookingIds } });
      await SystemLog.deleteMany({ entityId: { $in: createdBookingIds } });
      await Booking.deleteMany({ _id: { $in: createdBookingIds } });
    }
    if (createdNotificationIds.length > 0) {
      await Notification.deleteMany({ _id: { $in: createdNotificationIds } });
    }
    if (createdOverrideIds.length > 0) {
      await OverrideHistory.deleteMany({ _id: { $in: createdOverrideIds } });
    }
    if (createdLogIds.length > 0) {
      await SystemLog.deleteMany({ _id: { $in: createdLogIds } });
    }
    await disconnectDB().catch(() => {});
  }

  return results;
}

if (require.main === module) {
  runTests()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = { runTests };
