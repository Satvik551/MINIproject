import React, { useState, useEffect } from 'react';
import { Users, GraduationCap, BookOpen } from 'lucide-react';
import { api } from '../api/client';

export default function DirectoryView() {
  const [subTab, setSubTab] = useState('faculty');
  const [faculty, setFaculty] = useState([]);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [fRes, sRes, subRes] = await Promise.all([
          api.getFaculty(),
          api.getStudents(),
          api.getSubjects()
        ]);
        if (!active) return;
        setFaculty(fRes.faculty || []);
        setStudents(sRes.students || []);
        setSubjects(subRes.subjects || []);
      } catch (err) {
        if (active) setError(err.message);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const q = search.trim().toLowerCase();

  return (
    <div>
      <div
        className="card"
        style={{
          marginBottom: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${subTab === 'faculty' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubTab('faculty')}
          >
            <Users size={16} />
            Faculty ({faculty.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'students' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubTab('students')}
          >
            <GraduationCap size={16} />
            Students ({students.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'subjects' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubTab('subjects')}
          >
            <BookOpen size={16} />
            Subjects ({subjects.length})
          </button>
        </div>

        <input
          className="input"
          style={{ maxWidth: 280 }}
          placeholder="Filter by name, USN, or code..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="table-wrap">
          {subTab === 'faculty' && (
            <table>
              <thead>
                <tr>
                  <th>Faculty ID</th>
                  <th>Name</th>
                  <th>Designation</th>
                  <th>Email</th>
                  <th>Specialization</th>
                </tr>
              </thead>
              <tbody>
                {faculty
                  .filter(
                    (f) =>
                      !q ||
                      f.name.toLowerCase().includes(q) ||
                      f.facultyId.toLowerCase().includes(q)
                  )
                  .map((f) => (
                    <tr key={f._id}>
                      <td>
                        <strong>{f.facultyId}</strong>
                      </td>
                      <td>
                        {f.name}{' '}
                        {f.isHOD && (
                          <span className="role-badge role-HOD" style={{ marginLeft: 6 }}>
                            HOD
                          </span>
                        )}
                      </td>
                      <td>{f.designation}</td>
                      <td>{f.email}</td>
                      <td>{f.specialization}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {subTab === 'students' && (
            <table>
              <thead>
                <tr>
                  <th>Roll #</th>
                  <th>USN</th>
                  <th>Name</th>
                  <th>Division</th>
                  <th>Email</th>
                </tr>
              </thead>
              <tbody>
                {students
                  .filter(
                    (s) =>
                      !q ||
                      s.name.toLowerCase().includes(q) ||
                      s.usn.toLowerCase().includes(q)
                  )
                  .map((s) => (
                    <tr key={s._id}>
                      <td>{s.rollNumber}</td>
                      <td>
                        <strong>{s.usn}</strong>
                      </td>
                      <td>{s.name}</td>
                      <td>
                        {s.department} • {s.semesterLabel} ({s.divisionId?.divisionCode || 'CSE-5A'})
                      </td>
                      <td>{s.email}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {subTab === 'subjects' && (
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Subject Name</th>
                  <th>Type</th>
                  <th>Credits</th>
                  <th>Assigned Faculty</th>
                </tr>
              </thead>
              <tbody>
                {subjects
                  .filter(
                    (sub) =>
                      !q ||
                      sub.name.toLowerCase().includes(q) ||
                      sub.subjectCode.toLowerCase().includes(q)
                  )
                  .map((sub) => (
                    <tr key={sub._id}>
                      <td>
                        <strong>{sub.subjectCode}</strong>
                      </td>
                      <td>
                        {sub.name} ({sub.shortName})
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            sub.type === 'LAB' ? 'badge-booked' : 'badge-timetable'
                          }`}
                        >
                          {sub.type}
                        </span>
                      </td>
                      <td>{sub.credits}</td>
                      <td>{sub.facultyId?.name}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
