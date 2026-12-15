import React, { useState, useEffect } from 'react';
import { RefreshCw, ShieldAlert, History } from 'lucide-react';
import { api } from '../api/client';

function statusBadge(status) {
  switch (status) {
    case 'APPROVED':
      return 'badge badge-free';
    case 'OVERRIDDEN':
      return 'badge badge-override';
    case 'PENDING':
      return 'badge badge-booked';
    case 'REJECTED':
      return 'badge badge-unavailable';
    default:
      return 'badge badge-unavailable';
  }
}

export default function BookingsView({ currentUser, refreshTrigger }) {
  const [bookings, setBookings] = useState([]);
  const [overrides, setOverrides] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [tab, setTab] = useState('bookings');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canViewOverrides = ['HOD', 'ADMIN'].includes(currentUser?.role);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const bRes = await api.getBookings(statusFilter ? { status: statusFilter } : {});
      setBookings(bRes.bookings || []);
      if (canViewOverrides) {
        const oRes = await api.getOverrides();
        setOverrides(oRes.overrides || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [statusFilter, refreshTrigger]);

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
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`btn ${tab === 'bookings' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setTab('bookings')}
          >
            <History size={16} />
            All Bookings ({bookings.length})
          </button>
          {canViewOverrides && (
            <button
              type="button"
              className={`btn ${tab === 'overrides' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setTab('overrides')}
            >
              <ShieldAlert size={16} />
              HOD Override Audit ({overrides.length})
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {tab === 'bookings' && (
            <select
              className="select"
              style={{ width: 170 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="APPROVED">APPROVED</option>
              <option value="OVERRIDDEN">OVERRIDDEN</option>
              <option value="PENDING">PENDING</option>
              <option value="REJECTED">REJECTED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          )}
          <button type="button" className="btn btn-outline" onClick={loadData} disabled={loading}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {tab === 'bookings' ? (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Booking Code</th>
                  <th>Resource</th>
                  <th>Date &amp; Slot</th>
                  <th>Faculty / Role</th>
                  <th>Purpose</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {bookings.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>
                      No bookings found. Use Availability &amp; Booking to reserve a free classroom or laboratory.
                    </td>
                  </tr>
                )}
                {bookings.map((b) => (
                  <tr key={b._id}>
                    <td>
                      <strong>{b.bookingCode}</strong>
                      {b.overridesBookingId && (
                        <div style={{ fontSize: '0.74rem', color: '#7e22ce', marginTop: 2 }}>
                          HOD Priority Override
                        </div>
                      )}
                    </td>
                    <td>
                      <strong>{b.resourceId?.name || b.resourceCode}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {b.resourceType} • {b.resourceCode}{b.resourceId?.roomNumber || b.resourceId?.labNumber
                          ? ` • ${b.resourceId.roomNumber || b.resourceId.labNumber}`
                          : ''}
                      </div>
                    </td>
                    <td>
                      <div>{b.bookingDate}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {b.startTime} – {b.endTime} ({b.dayOfWeek})
                      </div>
                    </td>
                    <td>
                      <div>{b.facultyId?.name || 'N/A'}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {b.facultyId?.facultyId} • {b.bookedByRole}
                      </div>
                    </td>
                    <td>
                      <div>{b.purpose}</div>
                      {b.overrideReason && (
                        <div style={{ fontSize: '0.75rem', color: '#7e22ce', marginTop: 3 }}>
                          Override Reason: {b.overrideReason}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={statusBadge(b.status)}>{b.status}</span>
                      {b.rejectionReason && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                          {b.rejectionReason}
                        </div>
                      )}
                      {b.emailNotificationStatus && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>
                          Confirmation email: {b.emailNotificationStatus}
                          {b.emailNotificationError ? ` — ${b.emailNotificationError}` : ''}
                        </div>
                      )}
                      {b.overrideEmailNotificationStatus && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>
                          HOD notice email: {b.overrideEmailNotificationStatus}
                          {b.overrideEmailNotificationError ? ` — ${b.overrideEmailNotificationError}` : ''}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Resource</th>
                  <th>Date &amp; Slot</th>
                  <th>Original Faculty Booking</th>
                  <th>New HOD Booking</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {overrides.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>
                      No HOD override records yet.
                    </td>
                  </tr>
                )}
                {overrides.map((ov) => (
                  <tr key={ov._id}>
                    <td>
                      <strong>{ov.resourceCode}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {ov.resourceType}
                      </div>
                    </td>
                    <td>
                      <div>{ov.bookingDate}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {ov.startTime} – {ov.endTime}
                      </div>
                    </td>
                    <td>
                      <div>{ov.originalBookingId?.bookingCode}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {ov.affectedFacultyId?.name} ({ov.originalBookingId?.status})
                      </div>
                    </td>
                    <td>
                      <div>{ov.newBookingId?.bookingCode}</div>
                      <div style={{ fontSize: '0.76rem', color: '#047857' }}>
                        {ov.overriddenByFacultyId?.name} ({ov.newBookingId?.status})
                      </div>
                    </td>
                    <td>{ov.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
