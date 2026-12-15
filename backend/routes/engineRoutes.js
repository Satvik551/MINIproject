const express = require('express');
const osEngine = require('../engines/osEngine');
const dsaEngine = require('../engines/dsaEngine');
const dbmsEngine = require('../engines/dbmsEngine');
const { runEngineTestScope } = require('../engines/engineRunner');
const { SystemLog } = require('../models');
const { optionalAuthenticate } = require('../middleware/auth');

const router = express.Router();

// OS ENGINE (4 features)
router.post('/os/scheduling', (req, res, next) => {
  try {
    res.json(osEngine.runProcessScheduling(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/os/synchronization', async (req, res, next) => {
  try {
    res.json(await osEngine.runProcessSynchronization(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/os/resources', async (req, res, next) => {
  try {
    res.json(await osEngine.runResourceManagement(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/os/deadlock', (req, res, next) => {
  try {
    res.json(osEngine.runDeadlockDetection(req.body));
  } catch (err) {
    next(err);
  }
});

// DSA ENGINE (4 features)
router.post('/dsa/queues', (req, res, next) => {
  try {
    res.json(dsaEngine.runPriorityAndFifoQueue(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/dsa/hashmap', async (req, res, next) => {
  try {
    res.json(await dsaEngine.runHashMapLookup(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/dsa/graph', (req, res, next) => {
  try {
    res.json(dsaEngine.runGraphAlgorithms(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/dsa/intervals', (req, res, next) => {
  try {
    res.json(dsaEngine.runIntervalScheduling(req.body));
  } catch (err) {
    next(err);
  }
});

// DBMS ENGINE (4 features: Atomicity, Consistency, Isolation, Indexing & Query Optimization)
router.post('/dbms/atomicity', async (req, res, next) => {
  try {
    res.json(await dbmsEngine.executeAtomicBooking(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/dbms/consistency', async (req, res, next) => {
  try {
    res.json(await dbmsEngine.validateConsistency(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/dbms/isolation', async (req, res, next) => {
  try {
    res.json(await dbmsEngine.executeIsolatedConcurrentBookings(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/dbms/indexing', async (req, res, next) => {
  try {
    res.json(await dbmsEngine.runIndexingAndQueryOptimization(req.body));
  } catch (err) {
    next(err);
  }
});

// ENGINE EXECUTION CENTER TEST RUNNER
router.post('/tests/run', optionalAuthenticate, async (req, res, next) => {
  try {
    const scope = (req.body && req.body.scope) || 'ALL';
    const result = await runEngineTestScope(scope, req.user || null);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/tests/history', async (_req, res, next) => {
  try {
    const logs = await SystemLog.find({ action: { $regex: /^ENGINE_TEST_EXECUTION/ } })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    res.json({ count: logs.length, history: logs });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
