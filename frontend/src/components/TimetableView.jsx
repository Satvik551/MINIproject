import React, { useState, useEffect } from 'react';
import { CalendarDays } from 'lucide-react';
import { api } from '../api/client';

const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const DAYS = ['ALL', ...WEEKDAYS];

export default function TimetableView() {
  const [selectedDay, setSelectedDay] = useState('ALL');
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const orderedSlots = [...slots].sort((a, b) => {
    const dayOrder = WEEKDAYS.indexOf(a.dayOfWeek) - WEEKDAYS.indexOf(b.dayOfWeek);
    if (dayOrder !== 0) return dayOrder;
    const aStart = a.startMinute ?? (a.startTime || '').replace(':', '');
    const bStart = b.startMinute ?? (b.startTime || '').replace(':', '');
    return Number(aStart) - Number(bStart);
  });

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await api.getTimetable(selectedDay === 'ALL' ? '' : selectedDay);
        if (active) setSlots(res.timetable || []);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [selectedDay]);

  return (
    <div>
      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CalendarDays size={20} color="#4f46e5" />
            <div>
              <h3 style={{ fontSize: '1.05rem' }}>CSE 5th Semester • Division A Weekly Timetable</h3>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Official scheduled lectures &amp; labs cannot be overridden by bookings.
              </div>
            </div>
          </div>

          <div className="chip-row">
            {DAYS.map((day) => (
              <button
                key={day}
                type="button"
                className={`chip ${selectedDay === day ? 'active' : ''}`}
                onClick={() => setSelectedDay(day)}
              >
                {day}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Day</th>
                <th>Time Slot</th>
                <th>Subject</th>
                <th>Type</th>
                <th>Faculty</th>
                <th>Room / Lab</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>
                    Loading weekly timetable...
                  </td>
                </tr>
              )}
              {!loading && slots.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                    No timetable entries found. Run database seeding first.
                  </td>
                </tr>
              )}
              {!loading &&
                orderedSlots.map((slot) => (
                  <tr key={slot._id}>
                    <td>
                      <strong>{slot.dayOfWeek}</strong>
                    </td>
                    <td>
                      {slot.startTime} – {slot.endTime}
                    </td>
                    <td>
                      <strong>{slot.subjectId?.subjectCode}</strong> — {slot.subjectId?.name}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          slot.resourceType === 'LABORATORY' ? 'badge-booked' : 'badge-timetable'
                        }`}
                      >
                        {slot.subjectId?.type || slot.resourceType}
                      </span>
                    </td>
                    <td>{slot.facultyId?.name}</td>
                    <td>
                      <strong>{slot.resourceCode}</strong>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
