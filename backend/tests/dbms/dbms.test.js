const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const { connectDB, disconnectDB } = require('../../config/db');
const { Booking, Notification, OverrideHistory, SystemLog, Classroom } = require('../../models');
const dbmsEngine = require('../../engines/dbmsEngine');

function getFutureMonday(daysAhead = 35) {
  const d = new Date();
  const day = d.getDay();
  const offset = ((8 - day) % 7) || 7;
  d.setDate(d.getDate() + offset + daysAhead);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

describe('DBMS Engine (4 Features: Atomicity, Consistency, Isolation, Indexing & Query Optimization)', () => {
  const tag = Date.now();
  const createdBookingCodes = [];
  let initialRoom101Alloc = 0;

  beforeAll(async () => {
    await connectDB();
    const rm = await Classroom.findOne({ roomCode: 'ROOM-101' }).lean();
    initialRoom101Alloc = rm?.activeAllocationCount || 0;
  });

  afterAll(async () => {
    const docs = await Booking.find({ bookingCode: { $in: createdBookingCodes } }).lean();
    const ids = docs.map((d) => d._id);
    if (ids.length > 0) {
      await Notification.deleteMany({ relatedBookingId: { $in: ids } });
      await OverrideHistory.deleteMany({
        $or: [{ originalBookingId: { $in: ids } }, { newBookingId: { $in: ids } }]
      });
      await SystemLog.deleteMany({ entityId: { $in: ids } });
      await Booking.deleteMany({ _id: { $in: ids } });
    }
    await Classroom.updateOne(
      { roomCode: 'ROOM-101' },
      { $set: { activeAllocationCount: initialRoom101Alloc } }
    );
    await disconnectDB();
  });

  test('AT-01: Atomicity — successful all-or-nothing booking updates', async () => {
    const code = `BK-AT01-${tag}`;
    createdBookingCodes.push(code);
    const res = await dbmsEngine.executeAtomicBooking({
      bookingId: code,
      resourceId: 'ROOM-101',
      bookingDate: getFutureMonday(35),
      startTime: '09:00',
      endTime: '10:00',
      userRole: 'FACULTY',
      facultyId: 'FAC002',
      purpose: 'AT-01 All-or-Nothing Commit'
    });

    expect(res.status).toBe('APPROVED');
    expect(res.allOrNothingVerified).toBe(true);
    expect(res.resourceAllocation.currentAllocationCount).toBe(
      res.resourceAllocation.previousAllocationCount + 1
    );
    expect(res.activityLogId).toBeTruthy();
  });

  test('AT-02: Atomicity — failed booking operation leaves no partial allocation data', async () => {
    const code = `BK-AT02-${tag}`;
    const beforeRoom = await Classroom.findOne({ roomCode: 'ROOM-102' }).lean();

    await expect(
      dbmsEngine.executeAtomicBooking({
        bookingId: code,
        resourceId: 'ROOM-102',
        bookingDate: getFutureMonday(35),
        startTime: '09:00',
        endTime: '10:00',
        userRole: 'FACULTY',
        facultyId: 'FAC002',
        simulateFailureAtStep: 'ACTIVITY_LOG'
      })
    ).rejects.toThrow(/Simulated failure/);

    const afterRoom = await Classroom.findOne({ roomCode: 'ROOM-102' }).lean();
    const orphanBooking = await Booking.findOne({ bookingCode: code }).lean();

    expect(orphanBooking).toBeNull();
    expect(afterRoom.activeAllocationCount || 0).toBe(beforeRoom.activeAllocationCount || 0);
  });

  test('CO-01: Consistency — valid booking data accepted', async () => {
    const res = await dbmsEngine.validateConsistency({
      resourceId: 'ROOM-102',
      bookingDate: getFutureMonday(35),
      startTime: '10:00',
      endTime: '11:00',
      userRole: 'FACULTY',
      facultyId: 'FAC002',
      requiredCapacity: 50
    });
    expect(res.valid).toBe(true);
    expect(res.status).toBe('VALID');
  });

  test('CO-02: Consistency — invalid time interval rejected', async () => {
    const res = await dbmsEngine.validateConsistency({
      resourceId: 'ROOM-101',
      bookingDate: getFutureMonday(35),
      startTime: '11:00',
      endTime: '10:00',
      userRole: 'FACULTY',
      facultyId: 'FAC002'
    });
    expect(res.valid).toBe(false);
    expect(res.status).toBe('REJECTED');
    expect(res.message).toMatch(/Invalid time interval/i);
  });

  test('CO-03: Consistency — invalid user role rejected', async () => {
    const res = await dbmsEngine.validateConsistency({
      resourceId: 'ROOM-101',
      bookingDate: getFutureMonday(35),
      startTime: '10:00',
      endTime: '11:00',
      userRole: 'STUDENT',
      facultyId: 'FAC002'
    });
    expect(res.valid).toBe(false);
    expect(res.status).toBe('REJECTED');
    expect(res.message).toMatch(/Invalid user role/i);
  });

  test('CO-04: Consistency — invalid resource reference rejected', async () => {
    const res = await dbmsEngine.validateConsistency({
      resourceId: 'ROOM-999',
      bookingDate: getFutureMonday(35),
      startTime: '10:00',
      endTime: '11:00',
      userRole: 'FACULTY',
      facultyId: 'FAC002'
    });
    expect(res.valid).toBe(false);
    expect(res.status).toBe('REJECTED');
  });

  test('IS-01: Isolation — simultaneous overlapping requests allow only one', async () => {
    const isoDate = getFutureMonday(42);
    const codeA = `IS01A-${tag}`;
    const codeB = `IS01B-${tag}`;
    createdBookingCodes.push(codeA, codeB);

    const res = await dbmsEngine.executeIsolatedConcurrentBookings({
      resourceId: 'ROOM-101',
      bookingDate: isoDate,
      requests: [
        { requestId: 'REQ-A', bookingId: codeA, userRole: 'FACULTY', facultyId: 'FAC002', startTime: '10:00', endTime: '11:00' },
        { requestId: 'REQ-B', bookingId: codeB, userRole: 'FACULTY', facultyId: 'FAC003', startTime: '10:30', endTime: '11:30' }
      ]
    });

    expect(res.approvedCount).toBe(1);
    expect(res.rejectedCount).toBe(1);
    expect(res.overlappingApprovedInDb).toBe(1);
  });

  test('IS-02: Isolation — overlapping booking prevention rejects second overlapping request', async () => {
    const isoDate = getFutureMonday(49);
    const code1 = `IS02A-${tag}`;
    const code2 = `IS02B-${tag}`;
    createdBookingCodes.push(code1, code2);

    await dbmsEngine.executeAtomicBooking({
      bookingId: code1,
      resourceId: 'ROOM-103',
      bookingDate: isoDate,
      startTime: '10:00',
      endTime: '11:00',
      userRole: 'FACULTY',
      facultyId: 'FAC002'
    });

    await expect(
      dbmsEngine.executeAtomicBooking({
        bookingId: code2,
        resourceId: 'ROOM-103',
        bookingDate: isoDate,
        startTime: '10:30',
        endTime: '11:30',
        userRole: 'FACULTY',
        facultyId: 'FAC003'
      })
    ).rejects.toThrow(/already booked/i);
  });

  test('IS-03: Isolation — non-overlapping adjacent bookings are accepted', async () => {
    const isoDate = getFutureMonday(56);
    const code1 = `IS03A-${tag}`;
    const code2 = `IS03B-${tag}`;
    createdBookingCodes.push(code1, code2);

    const res = await dbmsEngine.executeIsolatedConcurrentBookings({
      resourceId: 'ROOM-102',
      bookingDate: isoDate,
      requests: [
        { requestId: 'REQ-1', bookingId: code1, userRole: 'FACULTY', facultyId: 'FAC002', startTime: '10:00', endTime: '11:00' },
        { requestId: 'REQ-2', bookingId: code2, userRole: 'FACULTY', facultyId: 'FAC003', startTime: '11:00', endTime: '12:00' }
      ]
    });

    expect(res.approvedCount).toBe(2);
    expect(res.rejectedCount).toBe(0);
  });

  test('IS-04: Isolation — concurrent HOD and faculty requests follow priority & override rules', async () => {
    const isoDate = getFutureMonday(63);
    const codeFac = `IS04F-${tag}`;
    const codeHod = `IS04H-${tag}`;
    createdBookingCodes.push(codeFac, codeHod);

    const res = await dbmsEngine.executeIsolatedConcurrentBookings({
      resourceId: 'ROOM-103',
      bookingDate: isoDate,
      requests: [
        { requestId: 'FAC-REQ', bookingId: codeFac, userRole: 'FACULTY', facultyId: 'FAC002', startTime: '14:00', endTime: '15:00' },
        { requestId: 'HOD-REQ', bookingId: codeHod, userRole: 'HOD', facultyId: 'FAC001', startTime: '14:00', endTime: '15:00', allowOverride: true, overrideReason: 'IS-04 HOD Priority' }
      ]
    });

    const hodResult = res.results.find((r) => r.requestId === 'HOD-REQ');
    if (hodResult?.bookingCode) createdBookingCodes.push(hodResult.bookingCode);
    expect(hodResult.status).toBe('APPROVED');
    expect(hodResult.action).toBe('HOD_OVERRIDE_APPROVED');
  });

  test('IQ-01..IQ-04: Index verification, indexed lookup, aggregation pipeline & explain stats', async () => {
    const out = await dbmsEngine.runIndexingAndQueryOptimization({
      resourceCode: 'ROOM-104',
      dayOfWeek: 'MONDAY'
    });

    // IQ-01: Index creation & verification
    expect(out.indexesSummary.users).toContain('idx_users_email_unique');
    expect(out.indexesSummary.students).toContain('idx_students_usn_unique');
    expect(out.indexesSummary.bookings).toContain('idx_bookings_active_slot_unique');

    // IQ-02: Indexed resource lookup (MongoDB 8.0 uses EXPRESS_IXSCAN or IXSCAN)
    expect(out.comparison.indexedClassroomLookup.stage).toMatch(/IXSCAN/);
    expect(out.comparison.indexedClassroomLookup.totalDocsExamined).toBe(1);

    // IQ-03: Aggregation query
    expect(out.aggregations.timetableByDay.length).toBeGreaterThanOrEqual(5);

    // IQ-04: Explain comparison (IXSCAN vs COLLSCAN)
    expect(out.comparison.forcedCollectionScan.stage).toBe('COLLSCAN');
    expect(out.comparison.forcedCollectionScan.totalDocsExamined).toBeGreaterThanOrEqual(
      out.comparison.indexedClassroomLookup.totalDocsExamined
    );
  });
});
