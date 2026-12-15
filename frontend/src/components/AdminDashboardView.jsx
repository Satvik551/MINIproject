import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Users,
  GraduationCap,
  DoorOpen,
  FlaskConical,
  Activity,
  Cpu,
  PlusCircle
} from 'lucide-react';
import { api } from '../api/client';

export default function AdminDashboardView({ currentUser }) {
  const [overview, setOverview] = useState(null);
  const [classrooms, setClassrooms] = useState([]);
  const [laboratories, setLaboratories] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [subTab, setSubTab] = useState('monitoring');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Quick add student form
  const [newUsn, setNewUsn] = useState('');
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentEmail, setNewStudentEmail] = useState('');

  // Quick add faculty form
  const [newFacId, setNewFacId] = useState('');
  const [newFacName, setNewFacName] = useState('');
  const [newFacEmail, setNewFacEmail] = useState('');
  const [newFacDesig, setNewFacDesig] = useState('Assistant Professor');
  const [newFacPhone, setNewFacPhone] = useState('');
  const [newFacSpecialization, setNewFacSpecialization] = useState('');

  const [newRoomCode, setNewRoomCode] = useState('');
  const [newRoomNumber, setNewRoomNumber] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCapacity, setNewRoomCapacity] = useState('60');
  const [newRoomBuilding, setNewRoomBuilding] = useState('Academic Block A');
  const [newRoomFloor, setNewRoomFloor] = useState('1');

  const [newLabCode, setNewLabCode] = useState('');
  const [newLabNumber, setNewLabNumber] = useState('');
  const [newLabName, setNewLabName] = useState('');
  const [newLabCapacity, setNewLabCapacity] = useState('30');
  const [newLabWorkstations, setNewLabWorkstations] = useState('30');
  const [newLabBuilding, setNewLabBuilding] = useState('CS Lab Block');
  const [newLabFloor, setNewLabFloor] = useState('2');

  const isAdmin = currentUser?.role === 'ADMIN';

  async function loadAll() {
    setError('');
    try {
      const [ov, cRes, lRes, fRes] = await Promise.all([
        api.getAdminOverview(),
        api.getClassrooms(),
        api.getLaboratories(),
        api.getFaculty()
      ]);
      setOverview(ov);
      setClassrooms(cRes.classrooms || []);
      setLaboratories(lRes.laboratories || []);
      setFaculty(fRes.faculty || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleAddStudent(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await api.createStudent({
        usn: newUsn,
        name: newStudentName,
        email: newStudentEmail
      });
      setFeedback(`Added student ${newUsn}.`);
      setNewUsn('');
      setNewStudentName('');
      setNewStudentEmail('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddFaculty(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await api.createFaculty({
        facultyId: newFacId,
        name: newFacName,
        email: newFacEmail,
        designation: newFacDesig,
        phone: newFacPhone,
        specialization: newFacSpecialization
      });
      setFeedback(`Added faculty ${newFacId}.`);
      setNewFacId('');
      setNewFacName('');
      setNewFacEmail('');
      setNewFacPhone('');
      setNewFacSpecialization('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddClassroom(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await api.createClassroom({
        roomCode: newRoomCode, roomNumber: newRoomNumber, name: newRoomName,
        capacity: Number(newRoomCapacity), building: newRoomBuilding, floor: Number(newRoomFloor)
      });
      setFeedback(`Added classroom ${newRoomCode}.`);
      setNewRoomCode(''); setNewRoomNumber(''); setNewRoomName('');
      await loadAll();
    } catch (err) { setError(err.message); }
  }

  async function handleAddLaboratory(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await api.createLaboratory({
        labCode: newLabCode, labNumber: newLabNumber, name: newLabName,
        capacity: Number(newLabCapacity), workstations: Number(newLabWorkstations),
        building: newLabBuilding, floor: Number(newLabFloor)
      });
      setFeedback(`Added laboratory ${newLabCode}.`);
      setNewLabCode(''); setNewLabNumber(''); setNewLabName('');
      await loadAll();
    } catch (err) { setError(err.message); }
  }

  async function toggleResourceStatus(type, item) {
    setError('');
    setFeedback('');
    const nextStatus = item.operationalStatus === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE';
    const nextBookable = nextStatus === 'ACTIVE';
    try {
      if (type === 'CLASSROOM') {
        await api.updateClassroom(item._id, {
          operationalStatus: nextStatus,
          isBookable: nextBookable,
          unavailableReason: nextBookable ? null : 'Marked in maintenance by Admin'
        });
      } else {
        await api.updateLaboratory(item._id, {
          operationalStatus: nextStatus,
          isBookable: nextBookable,
          unavailableReason: nextBookable ? null : 'Marked in maintenance by Admin'
        });
      }
      setFeedback(`Updated ${item.roomCode || item.labCode} to ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  const c = overview?.counts;

  return (
    <div>
      {error && <div className="alert alert-error">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      {/* 3D Monitoring KPI Cards */}
      {c && (
        <div className="kpi-grid perspective-container">
          <div className="kpi-card card-3d hover-lift glow-border">
            <div className="kpi-header">
              <span>Students</span>
              <GraduationCap size={17} color="#2563eb" />
            </div>
            <div className="kpi-value">{c.students}</div>
            <div className="kpi-foot">CSE 5th Sem Division A</div>
          </div>

          <div className="kpi-card card-3d hover-lift glow-border">
            <div className="kpi-header">
              <span>Faculty &amp; HOD</span>
              <Users size={17} color="#7c3aed" />
            </div>
            <div className="kpi-value">
              {c.faculty} ({c.hodAccounts} HOD)
            </div>
            <div className="kpi-foot">Verified department accounts</div>
          </div>

          <div className="kpi-card card-3d hover-lift glow-border">
            <div className="kpi-header">
              <span>Rooms &amp; Labs</span>
              <DoorOpen size={17} color="#059669" />
            </div>
            <div className="kpi-value">
              {c.classrooms} / {c.laboratories}
            </div>
            <div className="kpi-foot">{c.initiallyFreeClassrooms} initially free classrooms</div>
          </div>

          <div className="kpi-card card-3d hover-lift glow-border">
            <div className="kpi-header">
              <span>Bookings &amp; Overrides</span>
              <ShieldCheck size={17} color="#d97706" />
            </div>
            <div className="kpi-value">
              {c.totalBookings} / {c.overridesTotal}
            </div>
            <div className="kpi-foot">
              Approved: {c.bookingStatusBreakdown.APPROVED} • Overridden: {c.bookingStatusBreakdown.OVERRIDDEN}
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="dashboard-card" style={{ padding: 14, marginBottom: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn ${subTab === 'monitoring' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setSubTab('monitoring')}
        >
          <Activity size={16} />
          System Activity &amp; Engine Runs
        </button>
        {isAdmin && (
          <button
            type="button"
            className={`btn ${subTab === 'manage' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubTab('manage')}
          >
            <FlaskConical size={16} />
            Manage Students, Faculty, Rooms &amp; Labs
          </button>
        )}
      </div>

      {subTab === 'monitoring' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 18 }}>
          <div className="dashboard-card card-3d" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Cpu size={18} color="#2563eb" />
              <h3>Engine Execution Summaries</h3>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Executed At</th>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Result Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview?.engineExecutions || []).length === 0 && (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20 }}>
                        No engine executions logged yet.
                      </td>
                    </tr>
                  )}
                  {(overview?.engineExecutions || []).map((log) => (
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

          <div className="dashboard-card card-3d" style={{ padding: 20 }}>
            <h3 style={{ marginBottom: 12 }}>Recent System Activity Logs</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>Level</th>
                    <th>Message</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview?.recentLogs || []).map((log) => (
                    <tr key={log._id}>
                      <td>{new Date(log.createdAt).toLocaleString()}</td>
                      <td>
                        <strong>{log.action}</strong>
                      </td>
                      <td>
                        <span className={`badge ${log.level === 'ERROR' ? 'badge-unavailable' : log.level === 'WARN' ? 'badge-booked' : 'badge-free'}`}>
                          {log.level}
                        </span>
                      </td>
                      <td>{log.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'manage' && isAdmin && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
            <form className="dashboard-card card-3d" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={handleAddStudent}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <PlusCircle size={17} color="#2563eb" />
                Add Student (CSE 5A)
              </h3>
              <input className="input" placeholder="USN (e.g., 1CR24CS051)" value={newUsn} onChange={(e) => setNewUsn(e.target.value)} required />
              <input className="input" placeholder="Full Name" value={newStudentName} onChange={(e) => setNewStudentName(e.target.value)} required />
              <input className="input" type="email" placeholder="Email" value={newStudentEmail} onChange={(e) => setNewStudentEmail(e.target.value)} required />
              <button type="submit" className="btn btn-primary">Add Student</button>
            </form>

            <form className="dashboard-card card-3d" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={handleAddFaculty}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <PlusCircle size={17} color="#7c3aed" />
                Add Faculty Member
              </h3>
              <input className="input" placeholder="Faculty ID (e.g., FAC011)" value={newFacId} onChange={(e) => setNewFacId(e.target.value)} required />
              <input className="input" placeholder="Full Name" value={newFacName} onChange={(e) => setNewFacName(e.target.value)} required />
              <input className="input" type="email" placeholder="Email" value={newFacEmail} onChange={(e) => setNewFacEmail(e.target.value)} required />
              <input className="input" placeholder="Designation" value={newFacDesig} onChange={(e) => setNewFacDesig(e.target.value)} required />
              <input className="input" placeholder="Phone (optional)" value={newFacPhone} onChange={(e) => setNewFacPhone(e.target.value)} />
              <input className="input" placeholder="Specialization (optional)" value={newFacSpecialization} onChange={(e) => setNewFacSpecialization(e.target.value)} />
              <button type="submit" className="btn btn-primary">Add Faculty</button>
            </form>

            <form className="dashboard-card card-3d" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={handleAddClassroom}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><PlusCircle size={17} color="#059669" />Add Classroom</h3>
              <input className="input" placeholder="Room Code (e.g., ROOM-110)" value={newRoomCode} onChange={(e) => setNewRoomCode(e.target.value)} required />
              <input className="input" placeholder="Room Number (e.g., 110)" value={newRoomNumber} onChange={(e) => setNewRoomNumber(e.target.value)} required />
              <input className="input" placeholder="Classroom Name" value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} required />
              <input className="input" type="number" min="1" placeholder="Capacity" value={newRoomCapacity} onChange={(e) => setNewRoomCapacity(e.target.value)} required />
              <input className="input" placeholder="Building" value={newRoomBuilding} onChange={(e) => setNewRoomBuilding(e.target.value)} />
              <input className="input" type="number" min="0" placeholder="Floor" value={newRoomFloor} onChange={(e) => setNewRoomFloor(e.target.value)} />
              <button type="submit" className="btn btn-primary">Add Classroom</button>
            </form>

            <form className="dashboard-card card-3d" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={handleAddLaboratory}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><PlusCircle size={17} color="#2563eb" />Add Laboratory</h3>
              <input className="input" placeholder="Lab Code (e.g., LAB-206)" value={newLabCode} onChange={(e) => setNewLabCode(e.target.value)} required />
              <input className="input" placeholder="Lab Number (e.g., 206)" value={newLabNumber} onChange={(e) => setNewLabNumber(e.target.value)} required />
              <input className="input" placeholder="Laboratory Name" value={newLabName} onChange={(e) => setNewLabName(e.target.value)} required />
              <input className="input" type="number" min="1" placeholder="Capacity" value={newLabCapacity} onChange={(e) => setNewLabCapacity(e.target.value)} required />
              <input className="input" type="number" min="1" placeholder="Workstations" value={newLabWorkstations} onChange={(e) => setNewLabWorkstations(e.target.value)} required />
              <input className="input" placeholder="Building" value={newLabBuilding} onChange={(e) => setNewLabBuilding(e.target.value)} />
              <input className="input" type="number" min="0" placeholder="Floor" value={newLabFloor} onChange={(e) => setNewLabFloor(e.target.value)} />
              <button type="submit" className="btn btn-primary">Add Laboratory</button>
            </form>
          </div>

          <div className="dashboard-card card-3d" style={{ padding: 20 }}>
            <h3 style={{ marginBottom: 12 }}>Faculty Directory ({faculty.length})</h3>
            <div className="table-wrap"><table><thead><tr><th>Faculty ID</th><th>Name</th><th>Email</th><th>Designation</th><th>Specialization</th><th>Phone</th></tr></thead>
              <tbody>{faculty.map((member) => <tr key={member._id}><td><strong>{member.facultyId}</strong></td><td>{member.name}</td><td>{member.email}</td><td>{member.designation}</td><td>{member.specialization || '—'}</td><td>{member.phone || '—'}</td></tr>)}</tbody>
            </table></div>
          </div>

          <div className="dashboard-card card-3d" style={{ padding: 20 }}>
            <h3 style={{ marginBottom: 12 }}>Manage Classrooms &amp; Laboratories Status</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Operational Status</th>
                    <th>Bookable</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {classrooms.map((rm) => (
                    <tr key={rm._id}>
                      <td><strong>{rm.roomCode}</strong></td>
                      <td>{rm.name}</td>
                      <td>CLASSROOM</td>
                      <td><span className="badge badge-config">{rm.operationalStatus}</span></td>
                      <td>{rm.isBookable ? 'Yes' : 'No'}</td>
                      <td>
                        <button type="button" className="btn btn-outline" onClick={() => toggleResourceStatus('CLASSROOM', rm)}>
                          Toggle Active/Maintenance
                        </button>
                      </td>
                    </tr>
                  ))}
                  {laboratories.map((lab) => (
                    <tr key={lab._id}>
                      <td><strong>{lab.labCode}</strong></td>
                      <td>{lab.name}</td>
                      <td>LABORATORY</td>
                      <td><span className="badge badge-config">{lab.operationalStatus}</span></td>
                      <td>{lab.isBookable ? 'Yes' : 'No'}</td>
                      <td>
                        <button type="button" className="btn btn-outline" onClick={() => toggleResourceStatus('LABORATORY', lab)}>
                          Toggle Active/Maintenance
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
