const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const request = require('supertest');
const { app } = require('../../server');
const { connectDB, disconnectDB } = require('../../config/db');
const dsaEngine = require('../../engines/dsaEngine');

describe('DSA Engine (4 Features)', () => {
  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    await disconnectDB();
  });

  test('DSA-01: Priority Queue (HOD=1, Faculty=2) and FIFO ordering preserve existing bookings', () => {
    const out = dsaEngine.runPriorityAndFifoQueue({
      requests: [
        { requestId: 'R1', userName: 'Faculty A', role: 'FACULTY' },
        { requestId: 'R2', userName: 'Faculty B', role: 'FACULTY' },
        { requestId: 'R3', userName: 'HOD CSE', role: 'HOD' }
      ],
      existingApprovedBookings: ['BKG-EXISTING']
    });

    expect(out.priorityQueueOrder.map((r) => r.requestId)).toEqual(['R3', 'R1', 'R2']);
    expect(out.fifoQueueOrder.map((r) => r.requestId)).toEqual(['R1', 'R2', 'R3']);
    expect(out.existingBookingsPreserved).toBe(1);
  });

  test('DSA-02: Hash Map O(1) lookup retrieves Classroom and Laboratory from Atlas', async () => {
    const roomRes = await request(app).post('/api/engines/dsa/hashmap').send({ resourceId: 'ROOM-101' });
    const labRes = await request(app).post('/api/engines/dsa/hashmap').send({ resourceId: 'LAB-201' });

    expect(roomRes.status).toBe(200);
    expect(roomRes.body.found).toBe(true);
    expect(roomRes.body.resource.type).toBe('CLASSROOM');
    expect(labRes.status).toBe(200);
    expect(labRes.body.found).toBe(true);
    expect(labRes.body.resource.type).toBe('LABORATORY');
  });

  test('DSA-03: Graph Algorithms execute BFS, DFS, and Cycle Detection', () => {
    const out = dsaEngine.runGraphAlgorithms({
      nodes: ['CSE-5A', 'ROOM-101', 'LAB-201', '21CSL56'],
      edges: [
        { from: 'CSE-5A', to: 'ROOM-101' },
        { from: 'CSE-5A', to: 'LAB-201' },
        { from: 'LAB-201', to: '21CSL56' },
        { from: '21CSL56', to: 'CSE-5A' }
      ],
      startNode: 'CSE-5A'
    });

    expect(out.bfsOrder[0]).toBe('CSE-5A');
    expect(out.bfsOrder).toHaveLength(4);
    expect(out.dfsOrder).toHaveLength(4);
    expect(out.hasCycle).toBe(true);
    expect(out.cycles.length).toBeGreaterThan(0);
  });

  test('DSA-04: Interval Scheduling detects overlap, accepts adjacent intervals, sorts & binary searches', () => {
    const overlap = dsaEngine.runIntervalScheduling({
      intervals: [
        { id: 'A', resourceCode: 'ROOM-101', startTime: '10:00', endTime: '11:00' },
        { id: 'B', resourceCode: 'ROOM-101', startTime: '10:30', endTime: '11:30' }
      ],
      searchResources: [{ code: 'ROOM-103' }, { code: 'ROOM-101' }, { code: 'ROOM-102' }],
      searchCode: 'ROOM-102'
    });
    expect(overlap.status).toBe('OVERLAP DETECTED');
    expect(overlap.overlapDetected).toBe(true);
    expect(overlap.searchResult.code).toBe('ROOM-102');

    const adjacent = dsaEngine.runIntervalScheduling({
      intervals: [
        { id: 'A', resourceCode: 'ROOM-101', startTime: '10:00', endTime: '11:00' },
        { id: 'B', resourceCode: 'ROOM-101', startTime: '11:00', endTime: '12:00' }
      ]
    });
    expect(adjacent.status).toBe('NO OVERLAP');
    expect(adjacent.overlapDetected).toBe(false);
  });
});
