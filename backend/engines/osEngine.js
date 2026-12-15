const { Classroom, Laboratory, Booking, Timetable } = require('../models');
const { parseTimeInterval, normalizeDateString, getDayOfWeek } = require('../utils/time');

/**
 * OS-01: Process Management and Scheduling (FCFS, Priority, Round Robin)
 */
function runProcessScheduling({ processes = [], algorithm = 'FCFS', timeQuantum = 2 } = {}) {
  const algo = String(algorithm || 'FCFS').trim().toUpperCase();
  if (!['FCFS', 'PRIORITY', 'ROUND_ROBIN'].includes(algo)) {
    const err = new Error(`Unsupported scheduling algorithm "${algorithm}". Use FCFS, PRIORITY, or ROUND_ROBIN.`);
    err.statusCode = 400;
    throw err;
  }

  if (!Array.isArray(processes) || processes.length === 0) {
    const err = new Error('At least one process is required for scheduling.');
    err.statusCode = 400;
    throw err;
  }

  const quantum = Number(timeQuantum) || 2;
  if (algo === 'ROUND_ROBIN' && quantum <= 0) {
    const err = new Error('timeQuantum must be greater than 0 for ROUND_ROBIN.');
    err.statusCode = 400;
    throw err;
  }

  const normalized = processes.map((p, index) => {
    const arrivalTime = Number(p.arrivalTime ?? 0);
    const burstTime = Number(p.burstTime);
    const priority = Number(p.priority ?? (p.role === 'HOD' ? 1 : 2));
    if (!p.pid || Number.isNaN(arrivalTime) || arrivalTime < 0 || Number.isNaN(burstTime) || burstTime <= 0) {
      const err = new Error(`Invalid process definition at index ${index}. pid, arrivalTime >= 0, and burstTime > 0 are required.`);
      err.statusCode = 400;
      throw err;
    }
    return {
      pid: String(p.pid),
      arrivalTime,
      burstTime,
      remainingTime: burstTime,
      priority,
      role: p.role || (priority === 1 ? 'HOD' : 'FACULTY'),
      resourceCode: p.resourceCode || 'ROOM-101',
      orderIndex: index,
      state: 'NEW',
      transitions: ['NEW -> READY']
    };
  });

  const ganttChart = [];
  const executionOrder = [];
  let currentTime = 0;

  if (algo === 'FCFS' || algo === 'PRIORITY') {
    const remaining = [...normalized];
    while (remaining.length > 0) {
      const ready = remaining.filter((p) => p.arrivalTime <= currentTime);
      if (ready.length === 0) {
        const nextArrival = Math.min(...remaining.map((p) => p.arrivalTime));
        ganttChart.push({ pid: 'IDLE', start: currentTime, end: nextArrival, duration: nextArrival - currentTime, state: 'IDLE' });
        currentTime = nextArrival;
        continue;
      }

      ready.sort((a, b) => {
        if (algo === 'PRIORITY' && a.priority !== b.priority) return a.priority - b.priority;
        if (a.arrivalTime !== b.arrivalTime) return a.arrivalTime - b.arrivalTime;
        return a.orderIndex - b.orderIndex;
      });

      const chosen = ready[0];
      const start = currentTime;
      const end = start + chosen.burstTime;
      chosen.state = 'TERMINATED';
      chosen.transitions.push(`READY -> RUNNING (${start}-${end})`, `RUNNING -> TERMINATED (${end})`);
      chosen.completionTime = end;
      chosen.turnaroundTime = end - chosen.arrivalTime;
      chosen.waitingTime = chosen.turnaroundTime - chosen.burstTime;

      ganttChart.push({ pid: chosen.pid, start, end, duration: chosen.burstTime, state: 'RUNNING' });
      executionOrder.push(chosen.pid);
      currentTime = end;
      remaining.splice(remaining.indexOf(chosen), 1);
    }
  } else {
    // ROUND_ROBIN
    const sortedByArrival = [...normalized].sort((a, b) =>
      a.arrivalTime !== b.arrivalTime ? a.arrivalTime - b.arrivalTime : a.orderIndex - b.orderIndex
    );
    const readyQueue = [];
    let idx = 0;

    while (idx < sortedByArrival.length || readyQueue.length > 0) {
      if (readyQueue.length === 0 && idx < sortedByArrival.length && sortedByArrival[idx].arrivalTime > currentTime) {
        const nextArrival = sortedByArrival[idx].arrivalTime;
        ganttChart.push({ pid: 'IDLE', start: currentTime, end: nextArrival, duration: nextArrival - currentTime, state: 'IDLE' });
        currentTime = nextArrival;
      }

      while (idx < sortedByArrival.length && sortedByArrival[idx].arrivalTime <= currentTime) {
        readyQueue.push(sortedByArrival[idx]);
        idx += 1;
      }

      const proc = readyQueue.shift();
      const slice = Math.min(quantum, proc.remainingTime);
      const start = currentTime;
      const end = start + slice;
      proc.remainingTime -= slice;
      currentTime = end;

      ganttChart.push({ pid: proc.pid, start, end, duration: slice, state: 'RUNNING' });
      executionOrder.push(proc.pid);
      proc.transitions.push(`READY -> RUNNING (${start}-${end})`);

      while (idx < sortedByArrival.length && sortedByArrival[idx].arrivalTime <= currentTime) {
        readyQueue.push(sortedByArrival[idx]);
        idx += 1;
      }

      if (proc.remainingTime > 0) {
        proc.transitions.push(`RUNNING -> READY (${end})`);
        readyQueue.push(proc);
      } else {
        proc.state = 'TERMINATED';
        proc.completionTime = end;
        proc.turnaroundTime = end - proc.arrivalTime;
        proc.waitingTime = proc.turnaroundTime - proc.burstTime;
        proc.transitions.push(`RUNNING -> TERMINATED (${end})`);
      }
    }
  }

  const totalWaiting = normalized.reduce((acc, p) => acc + p.waitingTime, 0);
  const totalTurnaround = normalized.reduce((acc, p) => acc + p.turnaroundTime, 0);

  return {
    featureId: 'OS-01',
    algorithm: algo,
    timeQuantum: algo === 'ROUND_ROBIN' ? quantum : null,
    executionOrder,
    ganttChart,
    processMetrics: normalized.map((p) => ({
      pid: p.pid,
      role: p.role,
      resourceCode: p.resourceCode,
      arrivalTime: p.arrivalTime,
      burstTime: p.burstTime,
      priority: p.priority,
      completionTime: p.completionTime,
      waitingTime: p.waitingTime,
      turnaroundTime: p.turnaroundTime,
      state: p.state,
      transitions: p.transitions
    })),
    averageWaitingTime: Number((totalWaiting / normalized.length).toFixed(2)),
    averageTurnaroundTime: Number((totalTurnaround / normalized.length).toFixed(2))
  };
}

/**
 * OS-02: Process Synchronization (Mutex & Critical Section Management)
 */
class AsyncMutex {
  constructor() {
    this._tail = Promise.resolve();
  }

  runExclusive(fn) {
    const run = this._tail.then(() => fn());
    this._tail = run.catch(() => {});
    return run;
  }
}

async function runProcessSynchronization({ resourceCode = 'ROOM-101', bookingDate = '2026-12-28', requests = [] } = {}) {
  if (!Array.isArray(requests) || requests.length === 0) {
    const err = new Error('At least one concurrent booking request is required.');
    err.statusCode = 400;
    throw err;
  }

  const normalizedDate = normalizeDateString(bookingDate);
  const mutex = new AsyncMutex();
  const criticalSectionBookings = [];
  const synchronizationTrace = [];
  let seq = 0;

  const evaluations = requests.map((req, index) => {
    const requestId = req.requestId || `REQ-${index + 1}`;
    const interval = parseTimeInterval(req.startTime, req.endTime);

    synchronizationTrace.push({
      step: ++seq,
      requestId,
      event: 'REQUEST_ARRIVED',
      detail: `${req.facultyName || requestId} requested ${resourceCode} (${interval.startTime}-${interval.endTime}) on ${normalizedDate}`
    });

    return mutex.runExclusive(async () => {
      synchronizationTrace.push({
        step: ++seq,
        requestId,
        event: 'ACQUIRE_MUTEX',
        detail: `${requestId} acquired critical-section lock on ${resourceCode}`
      });

      const conflict = criticalSectionBookings.find(
        (b) => b.startMinute < interval.endMinute && interval.startMinute < b.endMinute
      );

      if (conflict) {
        synchronizationTrace.push({
          step: ++seq,
          requestId,
          event: 'REJECTED_IN_CRITICAL_SECTION',
          detail: `Overlap detected with ${conflict.requestId} (${conflict.startTime}-${conflict.endTime}). Race condition prevented.`
        });
        synchronizationTrace.push({
          step: ++seq,
          requestId,
          event: 'RELEASE_MUTEX',
          detail: `${requestId} released critical-section lock`
        });
        return {
          requestId,
          facultyName: req.facultyName || requestId,
          resourceCode,
          bookingDate: normalizedDate,
          startTime: interval.startTime,
          endTime: interval.endTime,
          status: 'REJECTED',
          reason: `${resourceCode} is already allocated to ${conflict.requestId} (${conflict.startTime}-${conflict.endTime}).`
        };
      }

      const granted = {
        requestId,
        facultyName: req.facultyName || requestId,
        resourceCode,
        bookingDate: normalizedDate,
        startTime: interval.startTime,
        endTime: interval.endTime,
        startMinute: interval.startMinute,
        endMinute: interval.endMinute,
        status: 'APPROVED'
      };
      criticalSectionBookings.push(granted);

      synchronizationTrace.push({
        step: ++seq,
        requestId,
        event: 'APPROVED_IN_CRITICAL_SECTION',
        detail: `${requestId} committed booking inside critical section`
      });
      synchronizationTrace.push({
        step: ++seq,
        requestId,
        event: 'RELEASE_MUTEX',
        detail: `${requestId} released critical-section lock`
      });

      return {
        requestId,
        facultyName: granted.facultyName,
        resourceCode,
        bookingDate: normalizedDate,
        startTime: granted.startTime,
        endTime: granted.endTime,
        status: 'APPROVED'
      };
    });
  });

  const results = await Promise.all(evaluations);

  return {
    featureId: 'OS-02',
    resourceCode,
    bookingDate: normalizedDate,
    mutualExclusionEnforced: true,
    raceConditionPrevented: true,
    approvedCount: results.filter((r) => r.status === 'APPROVED').length,
    rejectedCount: results.filter((r) => r.status === 'REJECTED').length,
    results,
    synchronizationTrace
  };
}

/**
 * OS-03: Resource Management (Allocation, Availability, Release & Utilization)
 */
async function runResourceManagement({ bookingDate, startTime = '10:00', endTime = '11:00', simulateAction = null, targetCode = null } = {}) {
  const dateStr = bookingDate ? normalizeDateString(bookingDate) : '2026-12-28';
  const dayOfWeek = getDayOfWeek(dateStr);
  const interval = parseTimeInterval(startTime, endTime);

  const [classrooms, laboratories, timetableSlots, activeBookings] = await Promise.all([
    Classroom.find().sort({ roomCode: 1 }).lean(),
    Laboratory.find().sort({ labCode: 1 }).lean(),
    Timetable.find({
      dayOfWeek,
      isActive: true,
      startMinute: { $lt: interval.endMinute },
      endMinute: { $gt: interval.startMinute }
    }).lean(),
    Booking.find({
      bookingDate: dateStr,
      status: { $in: ['APPROVED', 'PENDING'] },
      startMinute: { $lt: interval.endMinute },
      endMinute: { $gt: interval.startMinute }
    }).lean()
  ]);

  const ttMap = new Map(timetableSlots.map((t) => [t.resourceCode, t]));
  const bookingMap = new Map(activeBookings.map((b) => [b.resourceCode, b]));

  const allResources = [
    ...classrooms.map((c) => ({
      code: c.roomCode,
      name: c.name,
      type: 'CLASSROOM',
      capacity: c.capacity,
      operationalStatus: c.operationalStatus,
      isBookable: c.isBookable,
      isInitiallyFree: c.isInitiallyFree
    })),
    ...laboratories.map((l) => ({
      code: l.labCode,
      name: l.name,
      type: 'LABORATORY',
      capacity: l.capacity,
      operationalStatus: l.operationalStatus,
      isBookable: l.isBookable,
      isInitiallyFree: false
    }))
  ].map((res) => {
    let state = 'FREE';
    if (!res.isBookable || res.operationalStatus !== 'ACTIVE') {
      state = res.operationalStatus;
    } else if (ttMap.has(res.code)) {
      state = 'TIMETABLE_OCCUPIED';
    } else if (bookingMap.has(res.code)) {
      state = 'ALLOCATED_BOOKING';
    }

    if (simulateAction && targetCode && res.code === String(targetCode).toUpperCase()) {
      if (simulateAction === 'ALLOCATE' && state === 'FREE') {
        state = 'SIMULATED_ALLOCATED';
      } else if (simulateAction === 'RELEASE' && (state === 'ALLOCATED_BOOKING' || state === 'SIMULATED_ALLOCATED')) {
        state = 'FREE';
      }
    }

    return { ...res, currentState: state };
  });

  const classroomItems = allResources.filter((r) => r.type === 'CLASSROOM');
  const labItems = allResources.filter((r) => r.type === 'LABORATORY');
  const freeClassrooms = classroomItems.filter((r) => r.currentState === 'FREE');
  const freeLabs = labItems.filter((r) => r.currentState === 'FREE');
  const utilizedCount = allResources.filter((r) => r.currentState !== 'FREE').length;

  return {
    featureId: 'OS-03',
    bookingDate: dateStr,
    dayOfWeek,
    timeWindow: `${interval.startTime} - ${interval.endTime}`,
    simulationApplied: simulateAction ? { action: simulateAction, targetCode } : null,
    summary: {
      totalResources: allResources.length,
      classroomsTotal: classroomItems.length,
      classroomsFree: freeClassrooms.length,
      laboratoriesTotal: labItems.length,
      laboratoriesFree: freeLabs.length,
      utilizedCount,
      utilizationPercent: allResources.length > 0 ? Number(((utilizedCount / allResources.length) * 100).toFixed(1)) : 0
    },
    resources: allResources
  };
}

/**
 * OS-04: Deadlock Detection and Handling (RAG, Wait-For Graph, Cycle Detection & Recovery)
 */
function runDeadlockDetection({ allocations = [], requests = [] } = {}) {
  if (!Array.isArray(allocations) && !Array.isArray(requests)) {
    const err = new Error('allocations and requests arrays are required.');
    err.statusCode = 400;
    throw err;
  }

  const holderByResource = new Map();
  const resourcesHeldByProcess = new Map();
  const processSet = new Set();

  for (const edge of allocations) {
    const p = String(edge.process);
    const r = String(edge.resource);
    processSet.add(p);
    holderByResource.set(r, p);
    if (!resourcesHeldByProcess.has(p)) resourcesHeldByProcess.set(p, []);
    resourcesHeldByProcess.get(p).push(r);
  }

  const waitForEdges = [];
  const waitForAdj = new Map();
  for (const req of requests) {
    const p = String(req.process);
    const r = String(req.resource);
    processSet.add(p);
    const holder = holderByResource.get(r);
    if (holder && holder !== p) {
      waitForEdges.push({ from: p, to: holder, waitingForResource: r });
      if (!waitForAdj.has(p)) waitForAdj.set(p, []);
      waitForAdj.get(p).push(holder);
    }
  }

  function detectCycles(adjMap, nodes) {
    const color = new Map(); // 0=WHITE, 1=GRAY, 2=BLACK
    for (const n of nodes) color.set(n, 0);
    const cycles = [];
    const stack = [];

    function dfs(u) {
      color.set(u, 1);
      stack.push(u);
      for (const v of adjMap.get(u) || []) {
        const c = color.get(v) || 0;
        if (c === 1) {
          const idx = stack.indexOf(v);
          cycles.push([...stack.slice(idx), v]);
        } else if (c === 0) {
          dfs(v);
        }
      }
      stack.pop();
      color.set(u, 2);
    }

    for (const n of nodes) {
      if ((color.get(n) || 0) === 0) dfs(n);
    }
    return cycles;
  }

  const cycles = detectCycles(waitForAdj, Array.from(processSet));
  const deadlockDetected = cycles.length > 0;

  let recoveryAction = null;
  if (deadlockDetected) {
    // Recovery: preempt the last process in the first cycle that holds resources
    const firstCycle = cycles[0];
    const victim = firstCycle.find((p) => (resourcesHeldByProcess.get(p) || []).length > 0) || firstCycle[0];
    const releasedResources = resourcesHeldByProcess.get(victim) || [];

    // Rebuild Wait-For Graph without victim
    const postAdj = new Map();
    for (const edge of waitForEdges) {
      if (edge.from !== victim && edge.to !== victim) {
        if (!postAdj.has(edge.from)) postAdj.set(edge.from, []);
        postAdj.get(edge.from).push(edge.to);
      }
    }
    const remainingNodes = Array.from(processSet).filter((p) => p !== victim);
    const remainingCycles = detectCycles(postAdj, remainingNodes);

    recoveryAction = {
      strategy: 'PROCESS_PREEMPTION_AND_RESOURCE_RELEASE',
      victimProcess: victim,
      releasedResources,
      postRecoveryCycles: remainingCycles,
      deadlockResolved: remainingCycles.length === 0
    };
  }

  return {
    featureId: 'OS-04',
    resourceAllocationGraph: {
      assignmentEdges: allocations,
      requestEdges: requests
    },
    waitForGraph: {
      nodes: Array.from(processSet),
      edges: waitForEdges
    },
    deadlockDetected,
    classification: deadlockDetected
      ? 'CIRCULAR_WAIT_DEADLOCK'
      : waitForEdges.length > 0
      ? 'ORDINARY_BOOKING_CONFLICT_NO_DEADLOCK'
      : 'CONFLICT_FREE',
    cycles,
    recoveryAction
  };
}

module.exports = {
  runProcessScheduling,
  runProcessSynchronization,
  runResourceManagement,
  runDeadlockDetection
};
