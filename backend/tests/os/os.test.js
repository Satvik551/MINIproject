const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const request = require('supertest');
const { app } = require('../../server');
const { connectDB, disconnectDB } = require('../../config/db');
const osEngine = require('../../engines/osEngine');

describe('OS Engine (4 Features)', () => {
  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    await disconnectDB();
  });

  test('OS-01: Process creation, FCFS, Priority (HOD=1), and Round Robin scheduling', () => {
    const processes = [
      { pid: 'P1', arrivalTime: 0, burstTime: 4, priority: 2, role: 'FACULTY' },
      { pid: 'P2', arrivalTime: 1, burstTime: 3, priority: 1, role: 'HOD' },
      { pid: 'P3', arrivalTime: 2, burstTime: 2, priority: 2, role: 'FACULTY' }
    ];

    const fcfs = osEngine.runProcessScheduling({ processes, algorithm: 'FCFS' });
    const priority = osEngine.runProcessScheduling({ processes, algorithm: 'PRIORITY' });
    const rr = osEngine.runProcessScheduling({ processes, algorithm: 'ROUND_ROBIN', timeQuantum: 2 });

    expect(fcfs.executionOrder).toEqual(['P1', 'P2', 'P3']);
    expect(fcfs.averageWaitingTime).toBe(2.67);
    expect(priority.executionOrder).toEqual(['P1', 'P2', 'P3']);
    expect(rr.ganttChart.length).toBeGreaterThanOrEqual(4);
    expect(rr.processMetrics.every((m) => m.state === 'TERMINATED')).toBe(true);
  });

  test('OS-02: Process Synchronization prevents concurrent race condition with mutex', async () => {
    const res = await osEngine.runProcessSynchronization({
      resourceCode: 'ROOM-101',
      bookingDate: '2026-12-28',
      requests: [
        { requestId: 'REQ-A', facultyName: 'Faculty A', startTime: '10:00', endTime: '11:00' },
        { requestId: 'REQ-B', facultyName: 'Faculty B', startTime: '10:30', endTime: '11:30' }
      ]
    });

    expect(res.mutualExclusionEnforced).toBe(true);
    expect(res.raceConditionPrevented).toBe(true);
    expect(res.approvedCount).toBe(1);
    expect(res.rejectedCount).toBe(1);
    expect(res.synchronizationTrace.some((e) => e.event === 'ACQUIRE_MUTEX')).toBe(true);
  });

  test('OS-03: Resource Management tracks classroom & lab availability and utilization via API', async () => {
    const res = await request(app)
      .post('/api/engines/os/resources')
      .send({ bookingDate: '2026-12-28', startTime: '10:00', endTime: '11:00' });

    expect(res.status).toBe(200);
    expect(res.body.summary.classroomsTotal).toBe(10);
    expect(res.body.summary.classroomsFree).toBe(3);
    expect(res.body.summary.laboratoriesTotal).toBe(5);
    expect(res.body.summary.utilizationPercent).toBeGreaterThan(0);
  });

  test('OS-04: Deadlock Detection distinguishes ordinary booking conflicts from circular deadlocks and recovers', () => {
    const ordinary = osEngine.runDeadlockDetection({
      allocations: [{ process: 'P1', resource: 'ROOM-101' }],
      requests: [{ process: 'P2', resource: 'ROOM-101' }]
    });
    expect(ordinary.deadlockDetected).toBe(false);
    expect(ordinary.classification).toBe('ORDINARY_BOOKING_CONFLICT_NO_DEADLOCK');

    const deadlock = osEngine.runDeadlockDetection({
      allocations: [
        { process: 'P1', resource: 'ROOM-101' },
        { process: 'P2', resource: 'LAB-201' }
      ],
      requests: [
        { process: 'P1', resource: 'LAB-201' },
        { process: 'P2', resource: 'ROOM-101' }
      ]
    });
    expect(deadlock.deadlockDetected).toBe(true);
    expect(deadlock.classification).toBe('CIRCULAR_WAIT_DEADLOCK');
    expect(deadlock.recoveryAction.deadlockResolved).toBe(true);
  });
});
