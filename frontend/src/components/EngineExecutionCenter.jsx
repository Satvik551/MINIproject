import React, { useState, useEffect } from 'react';
import {
  Cpu,
  GitBranch,
  Database,
  Play,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Sparkles
} from 'lucide-react';
import { api } from '../api/client';

const ENGINE_METADATA = [
  {
    key: 'OS',
    title: 'OS ENGINE – 4 FEATURES',
    subtitle: 'Operating Systems Core',
    icon: Cpu,
    accent: '#2563eb',
    features: [
      { id: 'OS-01', name: 'Process Management & Scheduling', desc: 'FCFS, Priority & Round Robin with Gantt chart & turnaround metrics' },
      { id: 'OS-02', name: 'Process Synchronization', desc: 'Mutex critical section lock preventing concurrent booking races' },
      { id: 'OS-03', name: 'Resource Management', desc: 'Classroom & laboratory allocation, release & live utilization' },
      { id: 'OS-04', name: 'Deadlock Detection & Handling', desc: 'RAG, Wait-For Graph cycle detection & preemption recovery' }
    ]
  },
  {
    key: 'DSA',
    title: 'DSA ENGINE – 4 FEATURES',
    subtitle: 'Data Structures & Algorithms',
    icon: GitBranch,
    accent: '#7c3aed',
    features: [
      { id: 'DSA-01', name: 'Priority Queue & FIFO Queue', desc: 'Min-Heap (HOD=1, Faculty=2) with strict FIFO tie-breaking' },
      { id: 'DSA-02', name: 'Hash Map & Resource Lookup', desc: 'O(1) average Map lookup by classroom or lab code' },
      { id: 'DSA-03', name: 'Graph Algorithms', desc: 'Adjacency list BFS, DFS traversal & 3-color cycle detection' },
      { id: 'DSA-04', name: 'Interval Scheduling & Searching', desc: 'Overlap detection, adjacent acceptance, Merge Sort & Binary Search' }
    ]
  },
  {
    key: 'DBMS',
    title: 'DBMS ENGINE – 4 FEATURES',
    subtitle: 'ACI Properties & Indexing',
    icon: Database,
    accent: '#059669',
    features: [
      { id: 'DBMS-01', name: 'Atomicity', desc: 'All-or-nothing booking, resource allocation & activity updates' },
      { id: 'DBMS-02', name: 'Consistency', desc: 'Schema, role, resource, interval, capacity & 3-free-rooms rules' },
      { id: 'DBMS-03', name: 'Isolation', desc: 'Concurrent booking lock, overlap rejection & HOD priority handling' },
      { id: 'DBMS-04', name: 'Indexing & Query Optimization', desc: 'IXSCAN vs COLLSCAN explain stats & aggregation pipelines' }
    ]
  }
];

function getNextWeekdayDate() {
  const d = new Date();
  const day = d.getDay();
  const offset = ((8 - day) % 7) || 7;
  d.setDate(d.getDate() + offset + 14);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function EngineExecutionCenter() {
  const [runningScope, setRunningScope] = useState('');
  const [engineStats, setEngineStats] = useState({});
  const [detailedCases, setDetailedCases] = useState([]);
  const [showDetails, setShowDetails] = useState(false);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');

  // Interactive 12-Feature Workbench state
  const [selectedFeature, setSelectedFeature] = useState('OS-01');
  const [algo, setAlgo] = useState('PRIORITY');
  const [intervalAEnd, setIntervalAEnd] = useState('11:00');
  const [intervalBStart, setIntervalBStart] = useState('10:30');
  const [consistencyStart, setConsistencyStart] = useState('11:00');
  const [consistencyEnd, setConsistencyEnd] = useState('10:00');
  const [consistencyRole, setConsistencyRole] = useState('FACULTY');
  const [lookupCode, setLookupCode] = useState('ROOM-101');
  const [interactiveResult, setInteractiveResult] = useState(null);
  const [runningInteractive, setRunningInteractive] = useState(false);

  async function loadHistory() {
    try {
      const res = await api.getEngineTestHistory();
      setHistory(res.history || []);
    } catch {
      // Ignore if backend unavailable
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function handleRunTests(scope) {
    setRunningScope(scope);
    setError('');
    try {
      const res = await api.runEngineTests(scope);
      const nextStats = { ...engineStats };
      const allCases = [];
      for (const s of res.summaries || []) {
        nextStats[s.engine] = s;
        allCases.push(...(s.cases || []));
      }
      setEngineStats(nextStats);
      setDetailedCases(allCases);
      setShowDetails(true);
      await loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningScope('');
    }
  }

  async function handleRunInteractiveFeature() {
    setRunningInteractive(true);
    setError('');
    setInteractiveResult(null);
    const futureDate = getNextWeekdayDate();
    try {
      let result;
      switch (selectedFeature) {
        case 'OS-01':
          result = await api.osScheduling({
            algorithm: algo,
            timeQuantum: 2,
            processes: [
              { pid: 'REQ-FAC1', arrivalTime: 0, burstTime: 4, priority: 2, role: 'FACULTY', resourceCode: 'ROOM-101' },
              { pid: 'REQ-HOD', arrivalTime: 1, burstTime: 3, priority: 1, role: 'HOD', resourceCode: 'ROOM-101' },
              { pid: 'REQ-FAC2', arrivalTime: 2, burstTime: 2, priority: 2, role: 'FACULTY', resourceCode: 'ROOM-102' }
            ]
          });
          break;
        case 'OS-02':
          result = await api.osSynchronization({
            resourceCode: 'ROOM-101',
            bookingDate: futureDate,
            requests: [
              { requestId: 'FAC-A', facultyName: 'Prof. Arvind', startTime: '10:00', endTime: '11:00' },
              { requestId: 'FAC-B', facultyName: 'Dr. Meenakshi', startTime: '10:30', endTime: '11:30' }
            ]
          });
          break;
        case 'OS-03':
          result = await api.osResources({ bookingDate: futureDate, startTime: '10:00', endTime: '11:00' });
          break;
        case 'OS-04':
          result = await api.osDeadlock({
            allocations: [
              { process: 'P1 (Faculty A)', resource: 'ROOM-101' },
              { process: 'P2 (Faculty B)', resource: 'LAB-201' }
            ],
            requests: [
              { process: 'P1 (Faculty A)', resource: 'LAB-201' },
              { process: 'P2 (Faculty B)', resource: 'ROOM-101' }
            ]
          });
          break;
        case 'DSA-01':
          result = await api.dsaQueues({
            requests: [
              { requestId: 'REQ-1', userName: 'Faculty A', role: 'FACULTY', resourceCode: 'ROOM-101' },
              { requestId: 'REQ-2', userName: 'Faculty B', role: 'FACULTY', resourceCode: 'ROOM-101' },
              { requestId: 'REQ-3', userName: 'HOD CSE', role: 'HOD', resourceCode: 'ROOM-101' }
            ],
            existingApprovedBookings: ['BKG-EXISTING-01']
          });
          break;
        case 'DSA-02':
          result = await api.dsaHashMap({ resourceId: lookupCode });
          break;
        case 'DSA-03':
          result = await api.dsaGraph({
            nodes: ['CSE-5A', 'ROOM-101', 'LAB-201', '21CSL56'],
            edges: [
              { from: 'CSE-5A', to: 'ROOM-101' },
              { from: 'CSE-5A', to: 'LAB-201' },
              { from: 'LAB-201', to: '21CSL56' },
              { from: '21CSL56', to: 'CSE-5A' }
            ],
            startNode: 'CSE-5A'
          });
          break;
        case 'DSA-04':
          result = await api.dsaIntervals({
            intervals: [
              { id: 'Booking A', resourceCode: 'ROOM-101', startTime: '10:00', endTime: intervalAEnd },
              { id: 'Booking B', resourceCode: 'ROOM-101', startTime: intervalBStart, endTime: '12:00' }
            ],
            searchResources: [
              { code: 'ROOM-101' },
              { code: 'ROOM-102' },
              { code: 'ROOM-103' },
              { code: 'LAB-201' }
            ],
            searchCode: lookupCode
          });
          break;
        case 'DBMS-01':
          result = await api.dbmsAtomicity({
            bookingId: `DEMO-AT-${Date.now()}`,
            resourceId: 'ROOM-102',
            bookingDate: futureDate,
            startTime: '16:00',
            endTime: '17:00',
            userRole: 'FACULTY',
            facultyId: 'FAC002',
            simulateFailureAtStep: 'ACTIVITY_LOG'
          });
          break;
        case 'DBMS-02':
          result = await api.dbmsConsistency({
            resourceId: lookupCode,
            bookingDate: futureDate,
            startTime: consistencyStart,
            endTime: consistencyEnd,
            userRole: consistencyRole,
            facultyId: 'FAC002'
          });
          break;
        case 'DBMS-03':
          result = await api.dbmsIsolation({
            resourceId: 'ROOM-103',
            bookingDate: futureDate,
            requests: [
              { requestId: 'REQ-A', userRole: 'FACULTY', facultyId: 'FAC002', startTime: '10:00', endTime: '11:00' },
              { requestId: 'REQ-B', userRole: 'FACULTY', facultyId: 'FAC003', startTime: '10:30', endTime: '11:30' }
            ]
          });
          break;
        case 'DBMS-04':
          result = await api.dbmsIndexing({ resourceCode: 'ROOM-104', dayOfWeek: 'MONDAY' });
          break;
        default:
          break;
      }
      setInteractiveResult(result);
    } catch (err) {
      setInteractiveResult({ error: err.message, details: err.details || null });
    } finally {
      setRunningInteractive(false);
    }
  }

  return (
    <div>
      {/* Header Banner */}
      <div
        className="dashboard-card card-3d glow-border"
        style={{
          padding: 22,
          marginBottom: 22,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="gradient-ring">
            <div className="gradient-ring-inner">
              <Sparkles size={20} />
            </div>
          </div>
          <div>
            <h2 style={{ fontSize: '1.35rem', letterSpacing: '-0.02em' }}>ENGINE EXECUTION CENTER</h2>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 3 }}>
              3 Independent Engines • 12 Live Features • Real MongoDB Atlas Execution &amp; System Logging
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleRunTests('ALL')}
            disabled={Boolean(runningScope)}
          >
            <Play size={15} />
            {runningScope === 'ALL' ? 'Running All Tests...' : 'Run All Tests'}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setShowDetails((s) => !s)}
            disabled={detailedCases.length === 0}
          >
            <FileText size={15} />
            {showDetails ? 'Hide Detailed Results' : 'View Detailed Results'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Three 3D Animated Engine Cards */}
      <div className="engine-grid perspective-container">
        {ENGINE_METADATA.map((eng) => {
          const Icon = eng.icon;
          const stat = engineStats[eng.key];
          const isRunning = runningScope === eng.key || runningScope === 'ALL';

          return (
            <div key={eng.key} className="animated-border card-3d hover-lift glow-border">
              <div className="engine-card-inner engine-card">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                      <div className="gradient-ring">
                        <div className="gradient-ring-inner">
                          <Icon size={18} />
                        </div>
                      </div>
                      <div>
                        <h3 style={{ fontSize: '1.05rem' }}>{eng.title}</h3>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {eng.subtitle}
                        </div>
                      </div>
                    </div>

                    {stat ? (
                      <span className={`badge ${stat.status === 'PASS' ? 'badge-free' : 'badge-unavailable'}`}>
                        {stat.status === 'PASS' ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                        {stat.status}
                      </span>
                    ) : (
                      <span className="badge badge-config">READY</span>
                    )}
                  </div>

                  {/* Four Feature Descriptions */}
                  <div className="feature-pill-list" style={{ marginTop: 14 }}>
                    {eng.features.map((f) => (
                      <div key={f.id} className="feature-pill">
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                          {f.id}: {f.name}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                          {f.desc}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Execution Metrics */}
                <div>
                  <div
                    className="detail-box"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, 1fr)',
                      gap: 8,
                      textAlign: 'center',
                      marginBottom: 12
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Tests</div>
                      <div style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                        {stat ? stat.totalTests : '—'}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Passed</div>
                      <div style={{ fontWeight: 800, color: '#059669' }}>
                        {stat ? stat.passed : '—'}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Failed</div>
                      <div style={{ fontWeight: 800, color: '#e11d48' }}>
                        {stat ? stat.failed : '—'}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Duration</div>
                      <div style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                        {stat ? `${stat.durationMs}ms` : '—'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    onClick={() => handleRunTests(eng.key)}
                    disabled={Boolean(runningScope)}
                  >
                    <Play size={15} />
                    {isRunning ? `Running ${eng.key} Tests...` : `Run ${eng.key} Tests`}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Results Table */}
      {showDetails && detailedCases.length > 0 && (
        <div className="dashboard-card card-3d" style={{ padding: 20, marginBottom: 24 }}>
          <h3 style={{ marginBottom: 12 }}>Detailed Test Execution Results ({detailedCases.length} Cases)</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Test ID</th>
                  <th>Feature</th>
                  <th>Test Case</th>
                  <th>Status</th>
                  <th>Duration</th>
                  <th>Observed Output</th>
                </tr>
              </thead>
              <tbody>
                {detailedCases.map((tc) => (
                  <tr key={tc.testId}>
                    <td>
                      <strong>{tc.testId}</strong>
                    </td>
                    <td>{tc.featureId}</td>
                    <td>{tc.name}</td>
                    <td>
                      <span className={`badge ${tc.status === 'PASS' ? 'badge-free' : 'badge-unavailable'}`}>
                        {tc.status}
                      </span>
                    </td>
                    <td>{tc.durationMs} ms</td>
                    <td style={{ maxWidth: 420 }}>
                      <code style={{ fontSize: '0.76rem', wordBreak: 'break-word' }}>
                        {tc.error ? `ERROR: ${tc.error}` : JSON.stringify(tc.actual)}
                      </code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Interactive 12-Feature Playground */}
      <div className="dashboard-card card-3d" style={{ padding: 22, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
          <div>
            <h3>Interactive Engine Feature Runner (12 Core Features)</h3>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Test any individual OS, DSA, or DBMS feature directly with live input and structured output.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="select"
              style={{ width: 300 }}
              value={selectedFeature}
              onChange={(e) => {
                setSelectedFeature(e.target.value);
                setInteractiveResult(null);
              }}
            >
              <optgroup label="OS Engine">
                <option value="OS-01">OS-01: Process Scheduling (FCFS / Priority / RR)</option>
                <option value="OS-02">OS-02: Process Synchronization (Mutex)</option>
                <option value="OS-03">OS-03: Resource Management (Live Utilization)</option>
                <option value="OS-04">OS-04: Deadlock Detection &amp; Recovery</option>
              </optgroup>
              <optgroup label="DSA Engine">
                <option value="DSA-01">DSA-01: Priority Queue (HOD=1) &amp; FIFO</option>
                <option value="DSA-02">DSA-02: Hash Map Resource Lookup</option>
                <option value="DSA-03">DSA-03: Graph BFS, DFS &amp; Cycle Detection</option>
                <option value="DSA-04">DSA-04: Interval Overlap &amp; Binary Search</option>
              </optgroup>
              <optgroup label="DBMS Engine (ACI + Indexing)">
                <option value="DBMS-01">DBMS-01: Atomicity (All-or-Nothing Rollback Demo)</option>
                <option value="DBMS-02">DBMS-02: Consistency Validation</option>
                <option value="DBMS-03">DBMS-03: Isolation (Concurrent Booking Guard)</option>
                <option value="DBMS-04">DBMS-04: Indexing &amp; Query Optimization (Explain)</option>
              </optgroup>
            </select>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRunInteractiveFeature}
              disabled={runningInteractive}
            >
              <Play size={15} />
              {runningInteractive ? 'Executing...' : `Execute ${selectedFeature}`}
            </button>
          </div>
        </div>

        {/* Contextual Parameters */}
        <div className="filter-bar" style={{ marginBottom: 14 }}>
          {selectedFeature === 'OS-01' && (
            <div className="field-group">
              <label className="field-label" htmlFor="os-algo">Scheduling Algorithm</label>
              <select id="os-algo" className="select" value={algo} onChange={(e) => setAlgo(e.target.value)}>
                <option value="FCFS">FCFS</option>
                <option value="PRIORITY">PRIORITY (HOD=1, Faculty=2)</option>
                <option value="ROUND_ROBIN">ROUND_ROBIN (Quantum=2)</option>
              </select>
            </div>
          )}

          {selectedFeature === 'DSA-04' && (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="dsa-a-end">Booking A (10:00 – End)</label>
                <input id="dsa-a-end" className="input" type="time" value={intervalAEnd} onChange={(e) => setIntervalAEnd(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="dsa-b-start">Booking B (Start – 12:00)</label>
                <input id="dsa-b-start" className="input" type="time" value={intervalBStart} onChange={(e) => setIntervalBStart(e.target.value)} />
              </div>
            </>
          )}

          {(selectedFeature === 'DSA-02' || selectedFeature === 'DBMS-02') && (
            <div className="field-group">
              <label className="field-label" htmlFor="lookup-code">Resource Code</label>
              <input id="lookup-code" className="input" value={lookupCode} onChange={(e) => setLookupCode(e.target.value)} />
            </div>
          )}

          {selectedFeature === 'DBMS-02' && (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="co-start">Start Time</label>
                <input id="co-start" className="input" type="time" value={consistencyStart} onChange={(e) => setConsistencyStart(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="co-end">End Time</label>
                <input id="co-end" className="input" type="time" value={consistencyEnd} onChange={(e) => setConsistencyEnd(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="co-role">User Role</label>
                <select id="co-role" className="select" value={consistencyRole} onChange={(e) => setConsistencyRole(e.target.value)}>
                  <option value="FACULTY">FACULTY</option>
                  <option value="HOD">HOD</option>
                  <option value="STUDENT">STUDENT (Invalid for booking)</option>
                </select>
              </div>
            </>
          )}
        </div>

        {/* Gantt Chart visualization for OS-01 */}
        {interactiveResult?.ganttChart && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 6 }}>
              Gantt Chart ({interactiveResult.algorithm}) — Avg Wait: {interactiveResult.averageWaitingTime} | Avg Turnaround: {interactiveResult.averageTurnaroundTime}
            </div>
            <div className="gantt-bar-track">
              {interactiveResult.ganttChart.map((seg, i) => {
                const colors = ['#2563eb', '#7c3aed', '#059669', '#d97706'];
                return (
                  <div
                    key={`${seg.pid}-${i}`}
                    className="gantt-segment"
                    style={{
                      flex: seg.duration,
                      background: seg.pid === 'IDLE' ? '#94a3b8' : colors[i % colors.length]
                    }}
                  >
                    <span>{seg.pid}</span>
                    <span style={{ fontSize: '0.68rem', opacity: 0.9 }}>
                      {seg.start}–{seg.end}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {interactiveResult && (
          <pre className="json-console">{JSON.stringify(interactiveResult, null, 2)}</pre>
        )}
      </div>

      {/* Saved Execution Logs in MongoDB */}
      <div className="dashboard-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Clock size={18} color="#2563eb" />
          <h3>Saved Engine Execution History (MongoDB systemlogs)</h3>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Summary</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20 }}>
                    No saved test runs yet. Click &quot;Run All Tests&quot; above to execute and persist results.
                  </td>
                </tr>
              )}
              {history.map((log) => (
                <tr key={log._id}>
                  <td>{new Date(log.createdAt).toLocaleString()}</td>
                  <td>
                    <span className="badge badge-timetable">{log.action}</span>
                  </td>
                  <td>{log.actorRole}</td>
                  <td>{log.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
