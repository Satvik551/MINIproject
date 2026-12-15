const { Classroom, Laboratory } = require('../models');
const { parseTimeInterval } = require('../utils/time');

/**
 * Min-Heap Priority Queue (HOD=1 > FACULTY=2, FIFO tie-breaking by sequenceNumber)
 */
class PriorityQueue {
  constructor() {
    this.heap = [];
    this.seq = 0;
  }

  enqueue(item) {
    const priority = item.priority ?? (String(item.role || '').toUpperCase() === 'HOD' ? 1 : 2);
    const node = { ...item, priority, sequenceNumber: ++this.seq };
    this.heap.push(node);
    this._bubbleUp(this.heap.length - 1);
    return node;
  }

  dequeue() {
    if (this.heap.length === 0) return null;
    const top = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this._sinkDown(0);
    }
    return top;
  }

  _compare(a, b) {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.sequenceNumber - b.sequenceNumber;
  }

  _bubbleUp(index) {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this._compare(this.heap[index], this.heap[parent]) < 0) {
        [this.heap[index], this.heap[parent]] = [this.heap[parent], this.heap[index]];
        index = parent;
      } else {
        break;
      }
    }
  }

  _sinkDown(index) {
    const len = this.heap.length;
    while (true) {
      let smallest = index;
      const left = 2 * index + 1;
      const right = 2 * index + 2;
      if (left < len && this._compare(this.heap[left], this.heap[smallest]) < 0) smallest = left;
      if (right < len && this._compare(this.heap[right], this.heap[smallest]) < 0) smallest = right;
      if (smallest === index) break;
      [this.heap[index], this.heap[smallest]] = [this.heap[smallest], this.heap[index]];
      index = smallest;
    }
  }
}

class FIFOQueue {
  constructor() {
    this.items = [];
  }
  enqueue(item) {
    this.items.push(item);
  }
  dequeue() {
    return this.items.shift() || null;
  }
}

/**
 * DSA-01: Priority Queue (HOD=1, Faculty=2) and FIFO Queue
 */
function runPriorityAndFifoQueue({ requests = [], existingApprovedBookings = [] } = {}) {
  if (!Array.isArray(requests) || requests.length === 0) {
    const err = new Error('requests array must contain at least one booking request.');
    err.statusCode = 400;
    throw err;
  }

  const pq = new PriorityQueue();
  const fifo = new FIFOQueue();

  for (const req of requests) {
    const role = String(req.role || 'FACULTY').toUpperCase();
    if (!['HOD', 'FACULTY', 'ADMIN'].includes(role)) {
      const err = new Error(`Invalid role "${req.role}" for queue request.`);
      err.statusCode = 400;
      throw err;
    }
    const priority = role === 'HOD' ? 1 : 2;
    const item = {
      requestId: req.requestId || `REQ-${fifo.items.length + 1}`,
      userName: req.userName || role,
      role,
      priority,
      resourceCode: req.resourceCode || 'ROOM-101',
      startTime: req.startTime || '10:00',
      endTime: req.endTime || '11:00'
    };
    pq.enqueue(item);
    fifo.enqueue(item);
  }

  const priorityOrder = [];
  while (pq.heap.length > 0) {
    priorityOrder.push(pq.dequeue());
  }

  const fifoOrder = [];
  while (fifo.items.length > 0) {
    fifoOrder.push(fifo.dequeue());
  }

  return {
    featureId: 'DSA-01',
    priorityPolicy: { HOD: 1, FACULTY: 2, tieBreaker: 'FIFO_SEQUENCE' },
    existingBookingsPreserved: existingApprovedBookings.length,
    priorityQueueOrder: priorityOrder,
    fifoQueueOrder: fifoOrder,
    complexity: {
      priorityEnqueue: 'O(log n)',
      priorityDequeue: 'O(log n)',
      fifoEnqueueDequeue: 'O(1)',
      space: 'O(n)'
    }
  };
}

/**
 * DSA-02: Hash Map and Resource Lookup
 */
async function runHashMapLookup({ resourceId, resources = null } = {}) {
  if (!resourceId || !String(resourceId).trim()) {
    const err = new Error('resourceId is required for Hash Map lookup.');
    err.statusCode = 400;
    throw err;
  }

  let dataset = resources;
  if (!dataset) {
    const [classrooms, laboratories] = await Promise.all([
      Classroom.find().lean(),
      Laboratory.find().lean()
    ]);
    dataset = [
      ...classrooms.map((c) => ({
        key: c.roomCode,
        id: c._id.toString(),
        type: 'CLASSROOM',
        name: c.name,
        capacity: c.capacity,
        operationalStatus: c.operationalStatus,
        isBookable: c.isBookable,
        isInitiallyFree: c.isInitiallyFree
      })),
      ...laboratories.map((l) => ({
        key: l.labCode,
        id: l._id.toString(),
        type: 'LABORATORY',
        name: l.name,
        capacity: l.capacity,
        operationalStatus: l.operationalStatus,
        isBookable: l.isBookable,
        isInitiallyFree: false
      }))
    ];
  }

  const hashMap = new Map();
  for (const item of dataset) {
    hashMap.set(String(item.key).toUpperCase(), item);
    if (item.id) hashMap.set(String(item.id), item);
  }

  const lookupKey = String(resourceId).trim().toUpperCase();
  const startNs = process.hrtime.bigint();
  const match = hashMap.get(lookupKey) || hashMap.get(String(resourceId).trim()) || null;
  const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;

  return {
    featureId: 'DSA-02',
    lookupKey,
    found: Boolean(match),
    resource: match,
    indexedEntriesCount: dataset.length,
    lookupTimeMs: Number(elapsedMs.toFixed(4)),
    complexity: {
      mapBuild: 'O(n)',
      lookup: 'O(1) average',
      space: 'O(n)'
    }
  };
}

/**
 * DSA-03: Graph Algorithms (Adjacency List, BFS, DFS, Cycle Detection)
 */
function runGraphAlgorithms({ nodes = [], edges = [], startNode = null } = {}) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    const err = new Error('At least one graph node is required.');
    err.statusCode = 400;
    throw err;
  }

  const adj = new Map();
  for (const n of nodes) adj.set(String(n), []);
  for (const e of edges) {
    const from = String(e.from);
    const to = String(e.to);
    if (!adj.has(from)) adj.set(from, []);
    if (!adj.has(to)) adj.set(to, []);
    adj.get(from).push(to);
  }

  const root = startNode && adj.has(String(startNode)) ? String(startNode) : String(nodes[0]);

  // BFS
  const bfsVisited = new Set([root]);
  const bfsQueue = [root];
  const bfsOrder = [];
  while (bfsQueue.length > 0) {
    const curr = bfsQueue.shift();
    bfsOrder.push(curr);
    for (const neighbor of adj.get(curr) || []) {
      if (!bfsVisited.has(neighbor)) {
        bfsVisited.add(neighbor);
        bfsQueue.push(neighbor);
      }
    }
  }

  // DFS + 3-Color Cycle Detection
  const dfsVisited = new Set();
  const dfsOrder = [];
  function dfsTraverse(u) {
    dfsVisited.add(u);
    dfsOrder.push(u);
    for (const neighbor of adj.get(u) || []) {
      if (!dfsVisited.has(neighbor)) dfsTraverse(neighbor);
    }
  }
  dfsTraverse(root);

  const color = new Map();
  for (const k of adj.keys()) color.set(k, 0);
  const stack = [];
  const cycles = [];

  function detectCycle(u) {
    color.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) || []) {
      const c = color.get(v) || 0;
      if (c === 1) {
        const idx = stack.indexOf(v);
        cycles.push([...stack.slice(idx), v]);
      } else if (c === 0) {
        detectCycle(v);
      }
    }
    stack.pop();
    color.set(u, 2);
  }

  for (const k of adj.keys()) {
    if (color.get(k) === 0) detectCycle(k);
  }

  const adjacencyList = {};
  for (const [k, v] of adj.entries()) adjacencyList[k] = v;

  return {
    featureId: 'DSA-03',
    startNode: root,
    adjacencyList,
    bfsOrder,
    dfsOrder,
    hasCycle: cycles.length > 0,
    cycles,
    complexity: {
      bfs: 'O(V + E)',
      dfs: 'O(V + E)',
      cycleDetection: 'O(V + E)',
      space: 'O(V + E)'
    }
  };
}

/**
 * DSA-04: Interval Scheduling, Overlap Detection, Binary Search & Merge Sort
 */
function mergeSortBy(arr, keyFn) {
  if (arr.length <= 1) return arr;
  const mid = Math.floor(arr.length / 2);
  const left = mergeSortBy(arr.slice(0, mid), keyFn);
  const right = mergeSortBy(arr.slice(mid), keyFn);
  const merged = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (keyFn(left[i]) <= keyFn(right[j])) {
      merged.push(left[i++]);
    } else {
      merged.push(right[j++]);
    }
  }
  return merged.concat(left.slice(i)).concat(right.slice(j));
}

function binarySearchByCode(sortedItems, targetCode) {
  let lo = 0;
  let hi = sortedItems.length - 1;
  const target = String(targetCode).toUpperCase();
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const val = String(sortedItems[mid].code).toUpperCase();
    if (val === target) return sortedItems[mid];
    if (val < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return null;
}

function runIntervalScheduling({ intervals = [], searchResources = [], searchCode = null } = {}) {
  if (!Array.isArray(intervals) || intervals.length === 0) {
    const err = new Error('At least one time interval is required.');
    err.statusCode = 400;
    throw err;
  }

  const parsed = intervals.map((item, idx) => {
    const iv = parseTimeInterval(item.startTime, item.endTime);
    return {
      id: item.id || `INT-${idx + 1}`,
      resourceCode: item.resourceCode || 'ROOM-101',
      startTime: iv.startTime,
      endTime: iv.endTime,
      startMinute: iv.startMinute,
      endMinute: iv.endMinute
    };
  });

  const sortedIntervals = mergeSortBy(parsed, (x) => x.startMinute);
  const overlappingPairs = [];

  for (let i = 0; i < sortedIntervals.length; i += 1) {
    for (let j = i + 1; j < sortedIntervals.length; j += 1) {
      const a = sortedIntervals[i];
      const b = sortedIntervals[j];
      if (b.startMinute >= a.endMinute) break; // Sorted by startMinute -> early stop!
      if (a.resourceCode === b.resourceCode) {
        overlappingPairs.push({
          first: a.id,
          second: b.id,
          resourceCode: a.resourceCode,
          firstWindow: `${a.startTime}-${a.endTime}`,
          secondWindow: `${b.startTime}-${b.endTime}`
        });
      }
    }
  }

  let searchResult = null;
  let sortedSearchPool = [];
  if (Array.isArray(searchResources) && searchResources.length > 0 && searchCode) {
    sortedSearchPool = mergeSortBy(
      searchResources.map((r) => ({ ...r, code: r.code || r.roomCode || r.labCode })),
      (x) => String(x.code).toUpperCase()
    );
    searchResult = binarySearchByCode(sortedSearchPool, searchCode);
  }

  return {
    featureId: 'DSA-04',
    overlapDetected: overlappingPairs.length > 0,
    status: overlappingPairs.length > 0 ? 'OVERLAP DETECTED' : 'NO OVERLAP',
    overlappingPairs,
    sortedIntervals,
    searchResult,
    complexity: {
      sortTime: 'O(n log n)',
      overlapScan: 'O(n log n + k)',
      binarySearch: 'O(log n)',
      space: 'O(n)'
    }
  };
}

module.exports = {
  PriorityQueue,
  FIFOQueue,
  runPriorityAndFifoQueue,
  runHashMapLookup,
  runGraphAlgorithms,
  runIntervalScheduling
};
