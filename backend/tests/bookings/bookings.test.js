const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const request = require('supertest');
const { app } = require('../../server');
const { connectDB, disconnectDB } = require('../../config/db');
const { Booking, Notification, OverrideHistory, SystemLog } = require('../../models');

function getFutureDate(daysAhead = 70) {
  const d = new Date();
  const day = d.getDay();
  const offset = ((8 - day) % 7) || 7;
  d.setDate(d.getDate() + offset + daysAhead);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

describe('RoomSync Bookings & HOD Override API', () => {
  let facultyToken = '';
  let secondFacultyToken = '';
  let hodToken = '';
  const createdBookingIds = [];
  const testDate = getFutureDate(70);

  beforeAll(async () => {
    await connectDB();
    const facLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'arvind.deshmukh@roomsync.demo', password: 'RoomSync@Demo123' });
    facultyToken = facLogin.body.token;

    const secondFacLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'niyasnadaf@gmail.com', password: 'RoomSync@Demo123' });
    secondFacultyToken = secondFacLogin.body.token;

    const hodLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'hod.cse@roomsync.demo', password: 'RoomSync@Demo123' });
    hodToken = hodLogin.body.token;
  });

  afterAll(async () => {
    if (createdBookingIds.length > 0) {
      await Notification.deleteMany({ relatedBookingId: { $in: createdBookingIds } });
      await OverrideHistory.deleteMany({
        $or: [
          { originalBookingId: { $in: createdBookingIds } },
          { newBookingId: { $in: createdBookingIds } }
        ]
      });
      await SystemLog.deleteMany({ entityId: { $in: createdBookingIds } });
      await Booking.deleteMany({ _id: { $in: createdBookingIds } });
    }
    await disconnectDB();
  });

  test('Faculty books ROOM-101, HOD inspects & overrides with confirmation, timetable class cannot be overridden', async () => {
    // 1. Verify 3 initially free classrooms
    const availBefore = await request(app)
      .get('/api/resources/availability')
      .query({ resourceType: 'CLASSROOM', bookingDate: testDate, startTime: '10:00', endTime: '11:00' });
    expect(availBefore.status).toBe(200);
    expect(availBefore.body.freeCount).toBe(3);

    // 2. Faculty books ROOM-101
    const bookRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        resourceType: 'CLASSROOM',
        resourceId: 'ROOM-101',
        bookingDate: testDate,
        startTime: '10:00',
        endTime: '11:00',
        purpose: 'Jest Supertest Faculty Session'
      });
    expect(bookRes.status).toBe(201);
    const facBookingId = bookRes.body.booking._id;
    createdBookingIds.push(facBookingId);

    // 2a. A competing faculty request is saved as REJECTED with its reason.
    const conflictRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${secondFacultyToken}`)
      .send({
        resourceType: 'CLASSROOM', resourceId: 'ROOM-101', bookingDate: testDate,
        startTime: '10:00', endTime: '11:00', purpose: 'Jest competing request'
      });
    expect(conflictRes.status).toBe(201);
    expect(conflictRes.body.booking.status).toBe('REJECTED');
    expect(conflictRes.body.booking.rejectionReason).toMatch(/already booked/i);
    expect(conflictRes.body.booking.conflictDetails.facultyEmail).toBe('arvind.deshmukh@roomsync.demo');
    createdBookingIds.push(conflictRes.body.booking._id);

    // 2b. Malformed dates are stored as rejected attempts with an explanation.
    const invalidRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        resourceType: 'CLASSROOM', resourceId: 'ROOM-102', bookingDate: 'not-a-date',
        startTime: '10:00', endTime: '11:00', purpose: 'Jest invalid date'
      });
    expect(invalidRes.status).toBe(201);
    expect(invalidRes.body.booking.status).toBe('REJECTED');
    expect(invalidRes.body.booking.rejectionReason).toBeTruthy();
    createdBookingIds.push(invalidRes.body.booking._id);

    // 2c. Concurrent requests for an overlapping window cannot both be approved.
    const concurrentRequests = await Promise.all([
      request(app).post('/api/bookings').set('Authorization', `Bearer ${facultyToken}`).send({
        resourceType: 'CLASSROOM', resourceId: 'ROOM-102', bookingDate: testDate,
        startTime: '14:00', endTime: '16:00', purpose: 'Jest concurrent request A'
      }),
      request(app).post('/api/bookings').set('Authorization', `Bearer ${secondFacultyToken}`).send({
        resourceType: 'CLASSROOM', resourceId: 'ROOM-102', bookingDate: testDate,
        startTime: '15:00', endTime: '17:00', purpose: 'Jest concurrent request B'
      })
    ]);
    concurrentRequests.forEach((result) => {
      expect(result.status).toBe(201);
      createdBookingIds.push(result.body.booking._id);
    });
    expect(concurrentRequests.map((result) => result.body.booking.status).sort())
      .toEqual(['APPROVED', 'REJECTED']);

    // 3. HOD searches same slot and sees faculty details + override prompt
    const hodCheck = await request(app)
      .get('/api/resources/availability')
      .set('Authorization', `Bearer ${hodToken}`)
      .query({
        resourceType: 'CLASSROOM',
        resourceId: 'ROOM-101',
        bookingDate: testDate,
        startTime: '10:00',
        endTime: '11:00'
      });
    expect(hodCheck.status).toBe(200);
    expect(hodCheck.body.canOverride).toBe(true);
    expect(hodCheck.body.overrideRequiresConfirmation).toBe(true);
    expect(hodCheck.body.existingBooking.facultyId.facultyId).toBe('FAC002');

    // 4. HOD overrides with confirmOverride: true
    const overrideRes = await request(app)
      .post(`/api/bookings/${facBookingId}/override`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        confirmOverride: true,
        reason: 'Supertest HOD Priority Review'
      });
    expect(overrideRes.status).toBe(201);
    createdBookingIds.push(overrideRes.body.hodBooking._id);
    expect(overrideRes.body.overriddenBooking.status).toBe('OVERRIDDEN');
    expect(['SENT', 'NOT_CONFIGURED', 'FAILED']).toContain(
      overrideRes.body.overriddenBooking.overrideEmailNotificationStatus
    );
    expect(overrideRes.body.hodBooking.status).toBe('APPROVED');

    // 5. Faculty notification exists
    const notifRes = await request(app)
      .get('/api/bookings/notifications/my')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.notifications.some((n) => n.type === 'BOOKING_OVERRIDDEN')).toBe(true);

    // 6. Official timetable class (ROOM-104) cannot be overridden or booked
    const ttRes = await request(app)
      .get('/api/resources/availability')
      .set('Authorization', `Bearer ${hodToken}`)
      .query({
        resourceType: 'CLASSROOM',
        resourceId: 'ROOM-104',
        bookingDate: testDate,
        startTime: '10:00',
        endTime: '11:00'
      });
    expect(ttRes.body.availabilityStatus).toBe('TIMETABLE_OCCUPIED');
    expect(ttRes.body.canOverride).toBe(false);
  });
});
