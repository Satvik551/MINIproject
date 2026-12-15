const assert = require('assert');
const { Booking, Notification, OverrideHistory, SystemLog, Classroom } = require('../models');
const osEngine = require('./osEngine');
const dsaEngine = require('./dsaEngine');
const dbmsEngine = require('./dbmsEngine');

function getFutureDate(daysAhead = 21) {
  const d = new Date();
  const day = d.getDay();
  const offset = ((8 - day) % 7) || 7;
  d.setDate(d.getDate() + offset + daysAhead);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

async function runCase(testId, featureId, name, fn) {
  const start = Date.now();
  try {
    const { input, expected, actual } = await fn();
    return {
      testId,
      featureId,
      name,
      status: 'PASS',
      durationMs: Date.now() - start,
      input,
      expected,
      actual,
      error: null
    };
  } catch (err) {
    return {
      testId,
      featureId,
      name,
      status: 'FAIL',
      durationMs: Date.now() - start,
      input: null,
      expected: null,
      actual: null,
      error: err.message
    };
  }
}

async function runOSTestSuite() {
  const cases = [];
  const futureDate = getFutureDate(21);

  cases.push(
    await runCase('OS-T1', 'OS-01', 'Process Management: FCFS, Priority & Round Robin', async () => {
      const processes = [
        { pid: 'P1', arrivalTime: 0, burstTime: 4, priority: 2, role: 'FACULTY' },
        { pid: 'P2', arrivalTime: 1, burstTime: 3, priority: 1, role: 'HOD' },
        { pid: 'P3', arrivalTime: 2, burstTime: 2, priority: 2, role: 'FACULTY' }
      ];
      const fcfs = osEngine.runProcessScheduling({ processes, algorithm: 'FCFS' });
      const prio = osEngine.runProcessScheduling({ processes, algorithm: 'PRIORITY' });
      const rr = osEngine.runProcessScheduling({ processes, algorithm: 'ROUND_ROBIN', timeQuantum: 2 });

      assert.deepStrictEqual(fcfs.executionOrder, ['P1', 'P2', 'P3']);
      assert.deepStrictEqual(prio.executionOrder, ['P1', 'P2', 'P3']); // P1 starts at t=0, P2 preempts/runs next at t=4 ahead of P3
      assert.ok(rr.ganttChart.length >= 4);
      return {
        input: { algorithm: 'FCFS | PRIORITY | ROUND_ROBIN', processes },
        expected: 'Valid Gantt charts, execution orders, and waiting/turnaround metrics',
        actual: {
          fcfsOrder: fcfs.executionOrder,
          fcfsAvgWait: fcfs.averageWaitingTime,
          prioOrder: prio.executionOrder,
          rrSlices: rr.ganttChart.length
        }
      };
    })
  );

  cases.push(
    await runCase('OS-T2', 'OS-02', 'Process Synchronization: Mutual Exclusion & Concurrent Conflict', async () => {
      const input = {
        resourceCode: 'ROOM-101',
        bookingDate: futureDate,
        requests: [
          { requestId: 'REQ-A', facultyName: 'Faculty A', startTime: '10:00', endTime: '11:00' },
          { requestId: 'REQ-B', facultyName: 'Faculty B', startTime: '10:30', endTime: '11:30' }
        ]
      };
      const out = await osEngine.runProcessSynchronization(input);
      assert.strictEqual(out.approvedCount, 1);
      assert.strictEqual(out.rejectedCount, 1);
      assert.strictEqual(out.raceConditionPrevented, true);
      return {
        input,
        expected: '1 APPROVED, 1 REJECTED inside critical section',
        actual: { approvedCount: out.approvedCount, rejectedCount: out.rejectedCount, results: out.results }
      };
    })
  );

  cases.push(
    await runCase('OS-T3', 'OS-03', 'Resource Management: Classroom & Lab Allocation Snapshot', async () => {
      const out = await osEngine.runResourceManagement({
        bookingDate: futureDate,
        startTime: '10:00',
        endTime: '11:00'
      });
      assert.strictEqual(out.summary.classroomsTotal, 10);
      assert.strictEqual(out.summary.laboratoriesTotal, 5);
      assert.strictEqual(out.summary.classroomsFree, 3);
      return {
        input: { bookingDate: futureDate, startTime: '10:00', endTime: '11:00' },
        expected: '10 classrooms (3 free), 5 laboratories, accurate utilization',
        actual: out.summary
      };
    })
  );

  cases.push(
    await runCase('OS-T4', 'OS-04', 'Deadlock Detection & Recovery vs Ordinary Conflict', async () => {
      const ordinary = osEngine.runDeadlockDetection({
        allocations: [{ process: 'P1', resource: 'ROOM-101' }],
        requests: [{ process: 'P2', resource: 'ROOM-101' }]
      });
      assert.strictEqual(ordinary.deadlockDetected, false);
      assert.strictEqual(ordinary.classification, 'ORDINARY_BOOKING_CONFLICT_NO_DEADLOCK');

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
      assert.strictEqual(deadlock.deadlockDetected, true);
      assert.strictEqual(deadlock.recoveryAction.deadlockResolved, true);
      return {
        input: { ordinaryScenario: 'P2 waits for P1', deadlockScenario: 'P1 <-> P2 circular wait' },
        expected: 'Ordinary conflict = no deadlock; circular wait = deadlock detected & resolved',
        actual: {
          ordinaryClassification: ordinary.classification,
          deadlockDetected: deadlock.deadlockDetected,
          recovery: deadlock.recoveryAction
        }
      };
    })
  );

  return summarizeEngineRun('OS', cases);
}

async function runDSATestSuite() {
  const cases = [];

  cases.push(
    await runCase('DSA-T1', 'DSA-01', 'Priority Queue (HOD=1, Faculty=2) & FIFO Ordering', async () => {
      const input = {
        requests: [
          { requestId: 'R1', userName: 'Faculty A', role: 'FACULTY' },
          { requestId: 'R2', userName: 'Faculty B', role: 'FACULTY' },
          { requestId: 'R3', userName: 'HOD CSE', role: 'HOD' }
        ],
        existingApprovedBookings: ['BKG-EXISTING']
      };
      const out = dsaEngine.runPriorityAndFifoQueue(input);
      assert.deepStrictEqual(
        out.priorityQueueOrder.map((x) => x.requestId),
        ['R3', 'R1', 'R2']
      );
      assert.deepStrictEqual(
        out.fifoQueueOrder.map((x) => x.requestId),
        ['R1', 'R2', 'R3']
      );
      return {
        input,
        expected: 'Priority order [R3, R1, R2], FIFO order [R1, R2, R3]',
        actual: {
          priorityOrder: out.priorityQueueOrder.map((x) => `${x.requestId}(p=${x.priority})`),
          fifoOrder: out.fifoQueueOrder.map((x) => x.requestId)
        }
      };
    })
  );

  cases.push(
    await runCase('DSA-T2', 'DSA-02', 'Hash Map Resource Lookup (Classroom & Lab)', async () => {
      const roomRes = await dsaEngine.runHashMapLookup({ resourceId: 'ROOM-101' });
      const labRes = await dsaEngine.runHashMapLookup({ resourceId: 'LAB-201' });
      assert.strictEqual(roomRes.found, true);
      assert.strictEqual(labRes.found, true);
      return {
        input: { keys: ['ROOM-101', 'LAB-201'] },
        expected: 'Both resources located in O(1) average hash map lookup',
        actual: {
          roomFound: roomRes.found,
          roomName: roomRes.resource.name,
          labFound: labRes.found,
          labName: labRes.resource.name
        }
      };
    })
  );

  cases.push(
    await runCase('DSA-T3', 'DSA-03', 'Graph Algorithms: BFS, DFS & Cycle Detection', async () => {
      const input = {
        nodes: ['ROOM-101', 'LAB-201', 'CSE-5A', 'DBMS'],
        edges: [
          { from: 'CSE-5A', to: 'ROOM-101' },
          { from: 'CSE-5A', to: 'LAB-201' },
          { from: 'LAB-201', to: 'DBMS' },
          { from: 'DBMS', to: 'CSE-5A' }
        ],
        startNode: 'CSE-5A'
      };
      const out = dsaEngine.runGraphAlgorithms(input);
      assert.strictEqual(out.hasCycle, true);
      assert.strictEqual(out.bfsOrder[0], 'CSE-5A');
      assert.strictEqual(out.dfsOrder.length, 4);
      return {
        input,
        expected: 'BFS/DFS cover all 4 nodes and cycle detected',
        actual: { bfsOrder: out.bfsOrder, dfsOrder: out.dfsOrder, hasCycle: out.hasCycle, cycles: out.cycles }
      };
    })
  );

  cases.push(
    await runCase('DSA-T4', 'DSA-04', 'Interval Scheduling: Overlap vs Adjacent & Binary Search', async () => {
      const overlapRes = dsaEngine.runIntervalScheduling({
        intervals: [
          { id: 'A', resourceCode: 'ROOM-101', startTime: '10:00', endTime: '11:00' },
          { id: 'B', resourceCode: 'ROOM-101', startTime: '10:30', endTime: '11:30' }
        ],
        searchResources: [{ code: 'ROOM-101' }, { code: 'ROOM-102' }, { code: 'ROOM-103' }],
        searchCode: 'ROOM-102'
      });
      const adjacentRes = dsaEngine.runIntervalScheduling({
        intervals: [
          { id: 'A', resourceCode: 'ROOM-101', startTime: '10:00', endTime: '11:00' },
          { id: 'B', resourceCode: 'ROOM-101', startTime: '11:00', endTime: '12:00' }
        ]
      });
      assert.strictEqual(overlapRes.status, 'OVERLAP DETECTED');
      assert.strictEqual(overlapRes.searchResult.code, 'ROOM-102');
      assert.strictEqual(adjacentRes.status, 'NO OVERLAP');
      return {
        input: { overlapping: '10:00-11:00 vs 10:30-11:30', adjacent: '10:00-11:00 vs 11:00-12:00' },
        expected: 'OVERLAP DETECTED for overlap; NO OVERLAP for adjacent; binary search finds ROOM-102',
        actual: {
          overlapStatus: overlapRes.status,
          adjacentStatus: adjacentRes.status,
          searchResult: overlapRes.searchResult.code
        }
      };
    })
  );

  return summarizeEngineRun('DSA', cases);
}

async function runDBMSTestSuite() {
  const cases = [];
  const tag = Date.now();
  const futureDate = getFutureDate(28);
  const cleanupBookingCodes = [];
  const initialRoom101 = await Classroom.findOne({ roomCode: 'ROOM-101' }).lean();
  const initialAlloc = initialRoom101?.activeAllocationCount || 0;

  try {
    // AT-01
    cases.push(
      await runCase('AT-01', 'DBMS-01', 'Atomicity: Successful All-or-Nothing Booking Updates', async () => {
        const bkCode = `BK-AT01-${tag}`;
        cleanupBookingCodes.push(bkCode);
        const res = await dbmsEngine.executeAtomicBooking({
          bookingId: bkCode,
          resourceId: 'ROOM-101',
          bookingDate: futureDate,
          startTime: '09:00',
          endTime: '10:00',
          userRole: 'FACULTY',
          facultyId: 'FAC002',
          purpose: 'AT-01 Atomic Commit Check'
        });
        assert.strictEqual(res.status, 'APPROVED');
        assert.strictEqual(res.resourceAllocation.currentAllocationCount, res.resourceAllocation.previousAllocationCount + 1);
        return {
          input: { bookingId: bkCode, resourceId: 'ROOM-101', startTime: '09:00', endTime: '10:00' },
          expected: 'Booking APPROVED, resource allocation incremented, activity logged',
          actual: { status: res.status, allocation: res.resourceAllocation, activityLogId: res.activityLogId }
        };
      })
    );

    // AT-02
    cases.push(
      await runCase('AT-02', 'DBMS-01', 'Atomicity: Failed Operation Leaves No Partial Allocation', async () => {
        const bkCode = `BK-AT02-${tag}`;
        const beforeRoom = await Classroom.findOne({ roomCode: 'ROOM-102' }).lean();
        await assert.rejects(() =>
          dbmsEngine.executeAtomicBooking({
            bookingId: bkCode,
            resourceId: 'ROOM-102',
            bookingDate: futureDate,
            startTime: '09:00',
            endTime: '10:00',
            userRole: 'FACULTY',
            facultyId: 'FAC002',
            simulateFailureAtStep: 'ACTIVITY_LOG'
          })
        );
        const afterRoom = await Classroom.findOne({ roomCode: 'ROOM-102' }).lean();
        const orphanBooking = await Booking.findOne({ bookingCode: bkCode }).lean();
        assert.strictEqual(orphanBooking, null);
        assert.strictEqual(afterRoom.activeAllocationCount || 0, beforeRoom.activeAllocationCount || 0);
        return {
          input: { bookingId: bkCode, resourceId: 'ROOM-102', simulateFailureAtStep: 'ACTIVITY_LOG' },
          expected: 'No booking record and no partial resource allocation count change',
          actual: { orphanBookingFound: Boolean(orphanBooking), allocationUnchanged: true }
        };
      })
    );

    // CO-01
    cases.push(
      await runCase('CO-01', 'DBMS-02', 'Consistency: Valid Booking Data Accepted', async () => {
        const out = await dbmsEngine.validateConsistency({
          resourceId: 'ROOM-102',
          bookingDate: futureDate,
          startTime: '10:00',
          endTime: '11:00',
          userRole: 'FACULTY',
          facultyId: 'FAC002'
        });
        assert.strictEqual(out.valid, true);
        return {
          input: { resourceId: 'ROOM-102', bookingDate: futureDate, startTime: '10:00', endTime: '11:00', userRole: 'FACULTY' },
          expected: 'VALID',
          actual: { status: out.status, checksPassed: out.checks.length }
        };
      })
    );

    // CO-02
    cases.push(
      await runCase('CO-02', 'DBMS-02', 'Consistency: Invalid Time Interval Rejected', async () => {
        const out = await dbmsEngine.validateConsistency({
          resourceId: 'ROOM-101',
          bookingDate: futureDate,
          startTime: '11:00',
          endTime: '10:00',
          userRole: 'FACULTY',
          facultyId: 'FAC002'
        });
        assert.strictEqual(out.valid, false);
        assert.match(out.message, /Invalid time interval/i);
        return {
          input: { resourceId: 'ROOM-101', startTime: '11:00', endTime: '10:00' },
          expected: 'REJECTED: Invalid time interval',
          actual: { status: out.status, message: out.message }
        };
      })
    );

    // CO-03
    cases.push(
      await runCase('CO-03', 'DBMS-02', 'Consistency: Invalid User Role Rejected', async () => {
        const out = await dbmsEngine.validateConsistency({
          resourceId: 'ROOM-101',
          bookingDate: futureDate,
          startTime: '10:00',
          endTime: '11:00',
          userRole: 'STUDENT',
          facultyId: 'FAC002'
        });
        assert.strictEqual(out.valid, false);
        assert.match(out.message, /Invalid user role/i);
        return {
          input: { resourceId: 'ROOM-101', userRole: 'STUDENT' },
          expected: 'REJECTED: Invalid user role',
          actual: { status: out.status, message: out.message }
        };
      })
    );

    // CO-04
    cases.push(
      await runCase('CO-04', 'DBMS-02', 'Consistency: Invalid Resource Reference Rejected', async () => {
        const out = await dbmsEngine.validateConsistency({
          resourceId: 'ROOM-999',
          bookingDate: futureDate,
          startTime: '10:00',
          endTime: '11:00',
          userRole: 'FACULTY',
          facultyId: 'FAC002'
        });
        assert.strictEqual(out.valid, false);
        return {
          input: { resourceId: 'ROOM-999' },
          expected: 'REJECTED: Resource not found',
          actual: { status: out.status, message: out.message }
        };
      })
    );

    // IS-01 & IS-02
    cases.push(
      await runCase('IS-01', 'DBMS-03', 'Isolation: Simultaneous Overlapping Requests (1 Approved, 1 Rejected)', async () => {
        const isoDate = getFutureDate(35);
        const res = await dbmsEngine.executeIsolatedConcurrentBookings({
          resourceId: 'ROOM-101',
          bookingDate: isoDate,
          requests: [
            { requestId: 'REQ-A', bookingId: `IS01-A-${tag}`, userRole: 'FACULTY', facultyId: 'FAC002', startTime: '10:00', endTime: '11:00' },
            { requestId: 'REQ-B', bookingId: `IS01-B-${tag}`, userRole: 'FACULTY', facultyId: 'FAC003', startTime: '10:30', endTime: '11:30' }
          ]
        });
        cleanupBookingCodes.push(`IS01-A-${tag}`, `IS01-B-${tag}`);
        assert.strictEqual(res.approvedCount, 1);
        assert.strictEqual(res.rejectedCount, 1);
        return {
          input: { resourceId: 'ROOM-101', reqA: '10:00-11:00', reqB: '10:30-11:30' },
          expected: '1 APPROVED, 1 REJECTED',
          actual: res.results
        };
      })
    );

    cases.push(
      await runCase('IS-02', 'DBMS-03', 'Isolation: Adjacent Non-Overlapping Bookings Accepted', async () => {
        const isoDate = getFutureDate(42);
        const res = await dbmsEngine.executeIsolatedConcurrentBookings({
          resourceId: 'ROOM-103',
          bookingDate: isoDate,
          requests: [
            { requestId: 'REQ-1', bookingId: `IS02-A-${tag}`, userRole: 'FACULTY', facultyId: 'FAC002', startTime: '10:00', endTime: '11:00' },
            { requestId: 'REQ-2', bookingId: `IS02-B-${tag}`, userRole: 'FACULTY', facultyId: 'FAC003', startTime: '11:00', endTime: '12:00' }
          ]
        });
        cleanupBookingCodes.push(`IS02-A-${tag}`, `IS02-B-${tag}`);
        assert.strictEqual(res.approvedCount, 2);
        assert.strictEqual(res.rejectedCount, 0);
        return {
          input: { resourceId: 'ROOM-103', req1: '10:00-11:00', req2: '11:00-12:00' },
          expected: '2 APPROVED, 0 REJECTED',
          actual: res.results
        };
      })
    );

    // IS-04 (concurrent HOD & faculty priority)
    cases.push(
      await runCase('IS-04', 'DBMS-03', 'Isolation: Concurrent HOD & Faculty Priority Handling', async () => {
        const isoDate = getFutureDate(49);
        const res = await dbmsEngine.executeIsolatedConcurrentBookings({
          resourceId: 'ROOM-102',
          bookingDate: isoDate,
          requests: [
            { requestId: 'FAC-REQ', bookingId: `IS04-F-${tag}`, userRole: 'FACULTY', facultyId: 'FAC002', startTime: '14:00', endTime: '15:00' },
            { requestId: 'HOD-REQ', bookingId: `IS04-H-${tag}`, userRole: 'HOD', facultyId: 'FAC001', startTime: '14:00', endTime: '15:00', allowOverride: true, overrideReason: 'IS-04 HOD Priority' }
          ]
        });
        cleanupBookingCodes.push(`IS04-F-${tag}`, `IS04-H-${tag}`);
        const hodOutcome = res.results.find((r) => r.requestId === 'HOD-REQ');
        if (hodOutcome?.bookingCode) cleanupBookingCodes.push(hodOutcome.bookingCode);
        assert.strictEqual(hodOutcome.status, 'APPROVED');
        return {
          input: { resourceId: 'ROOM-102', facultySlot: '14:00-15:00', hodOverride: true },
          expected: 'HOD request APPROVED with faculty record preserved as OVERRIDDEN',
          actual: res.results
        };
      })
    );

    // IQ-01..04
    cases.push(
      await runCase('IQ-01', 'DBMS-04', 'Indexing & Query Optimization: Index Verification, Explain Stats & Aggregation', async () => {
        const out = await dbmsEngine.runIndexingAndQueryOptimization({
          resourceCode: 'ROOM-104',
          dayOfWeek: 'MONDAY'
        });
        assert.ok(out.indexesSummary.bookings.includes('idx_bookings_active_slot_unique'));
        assert.match(out.comparison.indexedClassroomLookup.stage, /IXSCAN/);
        assert.strictEqual(out.comparison.indexedClassroomLookup.totalDocsExamined, 1);
        assert.strictEqual(out.comparison.forcedCollectionScan.stage, 'COLLSCAN');
        assert.ok(out.aggregations.timetableByDay.length >= 5);
        return {
          input: { resourceCode: 'ROOM-104', dayOfWeek: 'MONDAY' },
          expected: 'IXSCAN on indexed lookup vs COLLSCAN on natural scan + aggregation output',
          actual: {
            indexedStage: out.comparison.indexedClassroomLookup.stage,
            collScanStage: out.comparison.forcedCollectionScan.stage,
            indexedDocsExamined: out.comparison.indexedClassroomLookup.totalDocsExamined,
            collScanDocsExamined: out.comparison.forcedCollectionScan.totalDocsExamined,
            timetableDaysAggregated: out.aggregations.timetableByDay.length
          }
        };
      })
    );
  } finally {
    const testBookings = await Booking.find({ bookingCode: { $in: cleanupBookingCodes } }).lean();
    const ids = testBookings.map((b) => b._id);
    if (ids.length > 0) {
      await Notification.deleteMany({ relatedBookingId: { $in: ids } });
      await OverrideHistory.deleteMany({ $or: [{ originalBookingId: { $in: ids } }, { newBookingId: { $in: ids } }] });
      await SystemLog.deleteMany({ entityId: { $in: ids } });
      await Booking.deleteMany({ _id: { $in: ids } });
    }
    await Classroom.updateOne({ roomCode: 'ROOM-101' }, { $set: { activeAllocationCount: initialAlloc } });
  }

  return summarizeEngineRun('DBMS', cases);
}

function summarizeEngineRun(engineName, cases) {
  const passed = cases.filter((c) => c.status === 'PASS').length;
  const failed = cases.filter((c) => c.status === 'FAIL').length;
  const durationMs = cases.reduce((acc, c) => acc + c.durationMs, 0);
  return {
    engine: engineName,
    totalTests: cases.length,
    passed,
    failed,
    status: failed === 0 ? 'PASS' : 'FAIL',
    durationMs,
    executedAt: new Date().toISOString(),
    cases
  };
}

async function runEngineTestScope(scope = 'ALL', actorUser = null) {
  const normalized = String(scope || 'ALL').toUpperCase();
  const startedAt = Date.now();
  const summaries = [];

  if (normalized === 'OS' || normalized === 'ALL') {
    summaries.push(await runOSTestSuite());
  }
  if (normalized === 'DSA' || normalized === 'ALL') {
    summaries.push(await runDSATestSuite());
  }
  if (normalized === 'DBMS' || normalized === 'ALL') {
    summaries.push(await runDBMSTestSuite());
  }

  const totalTests = summaries.reduce((s, e) => s + e.totalTests, 0);
  const passed = summaries.reduce((s, e) => s + e.passed, 0);
  const failed = summaries.reduce((s, e) => s + e.failed, 0);
  const totalDurationMs = Date.now() - startedAt;
  const overallStatus = failed === 0 ? 'PASS' : 'FAIL';

  await SystemLog.create({
    action: `ENGINE_TEST_EXECUTION_${normalized}`,
    level: failed === 0 ? 'INFO' : 'ERROR',
    actorUserId: actorUser?._id || null,
    actorRole: actorUser?.role || 'SYSTEM',
    entityType: 'EngineExecution',
    message: `Executed ${normalized} engine test suite: ${passed}/${totalTests} passed in ${totalDurationMs}ms.`,
    metadata: {
      scope: normalized,
      totalTests,
      passed,
      failed,
      status: overallStatus,
      durationMs: totalDurationMs,
      engines: summaries.map((e) => ({
        engine: e.engine,
        passed: e.passed,
        failed: e.failed,
        durationMs: e.durationMs,
        status: e.status
      }))
    }
  });

  return {
    scope: normalized,
    status: overallStatus,
    totalTests,
    passed,
    failed,
    durationMs: totalDurationMs,
    executedAt: new Date().toISOString(),
    summaries
  };
}

module.exports = {
  runOSTestSuite,
  runDSATestSuite,
  runDBMSTestSuite,
  runEngineTestScope
};
