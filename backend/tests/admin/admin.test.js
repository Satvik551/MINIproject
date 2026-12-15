const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const request = require('supertest');
const { app } = require('../../server');
const { connectDB, disconnectDB } = require('../../config/db');
const { SystemLog } = require('../../models');

describe('Admin Dashboard, HOD Override Monitoring & Engine Execution Center API', () => {
  let adminToken = '';
  let studentToken = '';
  const createdEngineLogIds = [];

  beforeAll(async () => {
    await connectDB();
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@roomsync.demo', password: 'RoomSync@Demo123' });
    adminToken = adminLogin.body.token;

    const studentLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student001.cse5a@roomsync.demo', password: 'RoomSync@Demo123' });
    studentToken = studentLogin.body.token;
  });

  afterAll(async () => {
    if (createdEngineLogIds.length > 0) {
      await SystemLog.deleteMany({ _id: { $in: createdEngineLogIds } });
    }
    await disconnectDB();
  });

  test('Admin overview returns live metrics and enforces role access against students', async () => {
    const adminRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.counts.students).toBeGreaterThanOrEqual(50);
    expect(adminRes.body.counts.faculty).toBeGreaterThanOrEqual(10);
    expect(adminRes.body.counts.initiallyFreeClassrooms).toBe(3);

    const studentAttempt = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentAttempt.status).toBe(403);
  });

  test('Admin HOD Override Monitoring returns read-only audit payload', async () => {
    const res = await request(app)
      .get('/api/admin/overrides')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.readOnly).toBe(true);
    expect(Array.isArray(res.body.overrides)).toBe(true);
  });

  test('Engine Execution Center runs OS + DSA + DBMS suites and saves summary to systemlogs', async () => {
    const res = await request(app)
      .post('/api/engines/tests/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ scope: 'ALL' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('PASS');
    expect(res.body.failed).toBe(0);
    expect(res.body.summaries).toHaveLength(3);

    const saved = await SystemLog.findOne({ action: 'ENGINE_TEST_EXECUTION_ALL' })
      .sort({ createdAt: -1 })
      .lean();
    expect(saved).toBeTruthy();
    createdEngineLogIds.push(saved._id);
  });
});
