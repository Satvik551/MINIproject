import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Wrench,
  ShieldAlert,
  X,
  UserCheck
} from 'lucide-react';
import { api } from '../api/client';

const QUICK_SLOTS = [
  { label: '09:00 - 10:00', start: '09:00', end: '10:00' },
  { label: '10:00 - 11:00', start: '10:00', end: '11:00' },
  { label: '11:15 - 12:15', start: '11:15', end: '12:15' },
  { label: '14:00 - 16:00', start: '14:00', end: '16:00' }
];

function getNextMondayDate() {
  const d = new Date();
  const day = d.getDay();
  const offset = ((8 - day) % 7) || 7;
  d.setDate(d.getDate() + offset);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getCardStatusMeta(item) {
  switch (item.availabilityStatus) {
    case 'FREE':
      return {
        cardClass: 'is-free',
        badgeClass: 'badge-free',
        label: 'FREE',
        icon: <CheckCircle2 size={13} />
      };
    case 'BOOKED':
      return {
        cardClass: 'is-booked',
        badgeClass: 'badge-booked',
        label: `BOOKED (${item.existingBooking?.bookedByRole || 'FACULTY'})`,
        icon: <AlertTriangle size={13} />
      };
    case 'TIMETABLE_OCCUPIED':
      return {
        cardClass: 'is-timetable',
        badgeClass: 'badge-timetable',
        label: 'OFFICIAL TIMETABLE',
        icon: <Lock size={13} />
      };
    case 'MAINTENANCE':
    case 'UNAVAILABLE':
      return {
        cardClass: 'is-unavailable',
        badgeClass: 'badge-unavailable',
        label: item.availabilityStatus,
        icon: <Wrench size={13} />
      };
    default:
      return {
        cardClass: 'is-config',
        badgeClass: 'badge-config',
        label: item.availabilityStatus || 'RESERVED',
        icon: <Lock size={13} />
      };
  }
}

export default function AvailabilityFinder({ currentUser, onBookingUpdated }) {
  const [resourceType, setResourceType] = useState('CLASSROOM');
  const [bookingDate, setBookingDate] = useState(getNextMondayDate());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState('success');
  const [bookingDetailsModal, setBookingDetailsModal] = useState(null);
  const availabilityRequestId = useRef(0);

  // Booking modal state
  const [bookingModalItem, setBookingModalItem] = useState(null);
  const [bookingPurpose, setBookingPurpose] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // HOD override confirmation modal state
  const [overrideModalItem, setOverrideModalItem] = useState(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [overridePurpose, setOverridePurpose] = useState('');
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [submittingOverride, setSubmittingOverride] = useState(false);

  const canBook = ['FACULTY', 'HOD', 'ADMIN'].includes(currentUser?.role);

  async function fetchAvailability(overrides = {}) {
    const requestId = ++availabilityRequestId.current;
    setLoading(true);
    setError('');
    try {
      const result = await api.checkAvailability({
        resourceType: overrides.resourceType || resourceType,
        bookingDate: overrides.bookingDate || bookingDate,
        startTime: overrides.startTime || startTime,
        endTime: overrides.endTime || endTime
      });
      if (requestId === availabilityRequestId.current) setData(result);
    } catch (err) {
      if (requestId === availabilityRequestId.current) setError(err.message);
    } finally {
      if (requestId === availabilityRequestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    fetchAvailability();
    const refreshTimer = setInterval(() => fetchAvailability(), 8000);
    return () => clearInterval(refreshTimer);
  }, [resourceType, bookingDate, startTime, endTime]);

  async function handleCreateBooking(e) {
    e.preventDefault();
    if (!bookingModalItem) return;
    setSubmittingBooking(true);
    setError('');
    setFeedback('');
    try {
      const code =
        bookingModalItem.resource.roomCode || bookingModalItem.resource.labCode;
      const res = await api.createBooking({
        resourceType: bookingModalItem.resourceType,
        resourceId: bookingModalItem.resource._id,
        bookingDate,
        startTime,
        endTime,
        purpose: bookingPurpose
      });
      const emailMessage = res.booking.emailNotificationStatus === 'SENT'
        ? ` Confirmation email sent to ${currentUser?.email}.`
        : res.booking.emailNotificationStatus === 'NOT_CONFIGURED'
          ? ' Email is not configured yet. Set SMTP_EMAIL and SMTP_APP_PASSWORD in backend/.env, then restart the backend.'
          : res.booking.emailNotificationStatus === 'FAILED'
            ? ' Email delivery failed; check the backend email delivery status/logs.'
            : '';
      setFeedback(res.booking.status === 'APPROVED'
        ? `Booking ${res.booking.bookingCode} was automatically approved for ${code} on ${bookingDate} (${startTime} - ${endTime}).${emailMessage}`
        : `Booking ${res.booking.bookingCode} was automatically rejected: ${res.booking.rejectionReason}${emailMessage}`);
      setFeedbackTone(res.booking.status === 'APPROVED' && res.booking.emailNotificationStatus !== 'FAILED' ? 'success' : 'warning');
      if (res.booking.conflictDetails) {
        setBookingDetailsModal({
          ...res.booking.conflictDetails,
          resourceName: bookingModalItem.resource.name,
          resourceCode: code
        });
      }
      setBookingModalItem(null);
      setBookingPurpose('');
      await fetchAvailability();
      if (onBookingUpdated) onBookingUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingBooking(false);
    }
  }

  async function handleHodOverride(e) {
    e.preventDefault();
    if (!overrideModalItem?.existingBooking || !confirmChecked) return;
    setSubmittingOverride(true);
    setError('');
    setFeedback('');
    try {
      const res = await api.overrideBooking(overrideModalItem.existingBooking._id, {
        confirmOverride: true,
        reason: overrideReason,
        purpose: overridePurpose || overrideReason
      });
      setFeedback(
        `HOD override completed: Faculty booking ${res.overriddenBooking.bookingCode} marked OVERRIDDEN; HOD booking ${res.hodBooking.bookingCode} APPROVED. ${res.overriddenBooking.overrideEmailNotificationStatus === 'SENT' ? 'The affected faculty member was emailed.' : 'The affected faculty member received an in-app notice; email delivery is not configured or failed.'}`
      );
      setOverrideModalItem(null);
      setOverrideReason('');
      setOverridePurpose('');
      setConfirmChecked(false);
      await fetchAvailability();
      if (onBookingUpdated) onBookingUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingOverride(false);
    }
  }

  return (
    <div>
      {/* Filter Controls */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="filter-bar">
          <div className="field-group">
            <span className="field-label">Resource Type</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn ${resourceType === 'CLASSROOM' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setResourceType('CLASSROOM')}
              >
                Classrooms (10)
              </button>
              <button
                type="button"
                className={`btn ${resourceType === 'LABORATORY' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setResourceType('LABORATORY')}
              >
                Laboratories (5)
              </button>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="avail-date">
              <Calendar size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Booking Date
            </label>
            <input
              id="avail-date"
              className="input"
              type="date"
              value={bookingDate}
              onChange={(e) => setBookingDate(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="avail-start">
              <Clock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Start Time
            </label>
            <input
              id="avail-start"
              className="input"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="avail-end">
              End Time
            </label>
            <input
              id="avail-end"
              className="input"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => fetchAvailability()}
            disabled={loading}
          >
            <Search size={16} />
            {loading ? 'Checking...' : 'Check Live Availability'}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div className="chip-row">
            {QUICK_SLOTS.map((slot) => (
              <button
                key={slot.label}
                type="button"
                className={`chip ${startTime === slot.start && endTime === slot.end ? 'active' : ''}`}
                onClick={() => {
                  setStartTime(slot.start);
                  setEndTime(slot.end);
                  fetchAvailability({ startTime: slot.start, endTime: slot.end });
                }}
              >
                {slot.label}
              </button>
            ))}
          </div>

          {data && (
            <div style={{ display: 'flex', gap: 10, fontSize: '0.84rem', fontWeight: 600 }}>
              <span className="badge badge-free">Free: {data.freeCount}</span>
              <span className="badge badge-config">
                Occupied / Unavailable: {data.occupiedOrUnavailableCount}
              </span>
              <span className="badge badge-timetable">Total: {data.totalCount}</span>
            </div>
          )}
        </div>
      </div>

      {feedback && <div className={`alert alert-${feedbackTone}`}>{feedback}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {/* Room / Lab Cards */}
      <div className="room-grid perspective-container">
        {(data?.resources || []).map((item) => {
          const meta = getCardStatusMeta(item);
          const res = item.resource;
          const code = res.roomCode || res.labCode;
          const booking = item.existingBooking;
          const tt = item.timetableConflict;

          return (
            <div key={res._id} className={`room-card card-3d hover-lift ${meta.cardClass}`}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      {code} • Floor {res.floor} • Cap {res.capacity}
                    </div>
                    <h3 style={{ fontSize: '1.03rem', marginTop: 3 }}>{res.name}</h3>
                  </div>
                  <span className={`badge ${meta.badgeClass}`}>
                    {meta.icon}
                    {meta.label}
                  </span>
                </div>

                {/* Metadata pills */}
                <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {(res.facilities || res.softwareStack || []).slice(0, 4).map((tag) => (
                    <span
                      key={tag}
                      style={{
                        fontSize: '0.72rem',
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: '#f1f5f9',
                        color: '#475569'
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                {/* Dynamic Context Box */}
                <div className="detail-box" style={{ marginTop: 12 }}>
                  {item.available && (
                    <span style={{ color: '#047857', fontWeight: 600 }}>
                      Ready to book for {bookingDate} ({startTime} – {endTime}).
                    </span>
                  )}

                  {booking && (
                    <>
                      <div>
                        <strong>Booked By:</strong> {booking.facultyId?.name} ({booking.facultyId?.facultyId})
                      </div>
                      <div>
                        <strong>Role:</strong> {booking.bookedByRole} • <strong>Code:</strong> {booking.bookingCode}
                      </div>
                      <div>
                        <strong>Slot:</strong> {booking.startTime} – {booking.endTime}
                      </div>
                      <div>
                        <strong>Purpose:</strong> {booking.purpose}
                      </div>
                    </>
                  )}

                  {tt && (
                    <>
                      <div>
                        <strong>Subject:</strong> {tt.subjectId?.subjectCode} – {tt.subjectId?.name}
                      </div>
                      <div>
                        <strong>Faculty:</strong> {tt.facultyId?.name}
                      </div>
                      <div>
                        <strong>Division:</strong> {tt.divisionId?.divisionCode} ({tt.startTime} – {tt.endTime})
                      </div>
                    </>
                  )}

                  {!item.available && !booking && !tt && (
                    <div>{item.reason}</div>
                  )}
                </div>
              </div>

              {/* Card Action Footer */}
              <div>
                {item.available && canBook && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    onClick={() => {
                      setBookingModalItem(item);
                      setBookingPurpose('');
                    }}
                  >
                    Book {code}
                  </button>
                )}

                {item.available && !canBook && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                    View-only mode ({currentUser?.role})
                  </div>
                )}

                {booking && item.canOverride && (
                  <button
                    type="button"
                    className="btn btn-amber"
                    style={{ width: '100%' }}
                    onClick={() => {
                      setOverrideModalItem(item);
                      setOverrideReason('');
                      setOverridePurpose('');
                      setConfirmChecked(false);
                    }}
                  >
                    <ShieldAlert size={16} />
                    HOD Priority Override
                  </button>
                )}

                {booking && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ width: '100%', marginTop: item.canOverride ? 8 : 0 }}
                    onClick={() => setBookingDetailsModal({
                      ...booking,
                      resourceName: res.name,
                      resourceCode: code,
                      bookingDate: booking.bookingDate || data?.bookingDate || bookingDate
                    })}
                  >
                    View Booking Details
                  </button>
                )}

                {booking && !item.canOverride && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {item.overrideBlockedReason}
                  </div>
                )}

                {tt && (
                  <div style={{ fontSize: '0.76rem', color: '#4338ca', fontWeight: 600 }}>
                    Official timetable class — cannot be overridden.
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Booking Modal */}
      {bookingModalItem && (
        <div className="modal-backdrop">
          <div className="modal-panel">
            <div className="modal-header">
              <h3>
                Book {bookingModalItem.resource.roomCode || bookingModalItem.resource.labCode}
              </h3>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setBookingModalItem(null)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateBooking}>
              <div className="modal-body">
                <div className="detail-box">
                  <div>
                    <strong>Resource:</strong> {bookingModalItem.resource.name}
                  </div>
                  <div>
                    <strong>Date &amp; Slot:</strong> {bookingDate} ({startTime} – {endTime})
                  </div>
                  <div>
                    <strong>Requester:</strong> {currentUser?.name} ({currentUser?.role})
                  </div>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="booking-purpose">
                    Academic Purpose
                  </label>
                  <textarea
                    id="booking-purpose"
                    className="textarea"
                    rows={3}
                    placeholder="e.g., CSE 5A Extra DBMS Tutorial / Mini-Project Review"
                    value={bookingPurpose}
                    onChange={(e) => setBookingPurpose(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setBookingModalItem(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submittingBooking}>
                  {submittingBooking ? 'Confirming...' : 'Confirm Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* HOD Override Confirmation Modal */}
      {overrideModalItem?.existingBooking && (
        <div className="modal-backdrop">
          <div className="modal-panel">
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldAlert size={20} color="#d97706" />
                <h3>Confirm HOD Priority Override</h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setOverrideModalItem(null)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleHodOverride}>
              <div className="modal-body">
                <div className="alert alert-warning" style={{ marginBottom: 0 }}>
                  <UserCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>Existing Faculty Reservation Detected</strong>
                    <div style={{ marginTop: 4 }}>
                      Faculty: <strong>{overrideModalItem.existingBooking.facultyId?.name}</strong> (
                      {overrideModalItem.existingBooking.facultyId?.facultyId})
                      <br />
                      Email: {overrideModalItem.existingBooking.facultyId?.email}
                      <br />
                      Booking Code: <strong>{overrideModalItem.existingBooking.bookingCode}</strong>
                      <br />
                      Original Purpose: {overrideModalItem.existingBooking.purpose}
                    </div>
                  </div>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="override-reason">
                    Override Reason (sent to affected faculty)
                  </label>
                  <input
                    id="override-reason"
                    className="input"
                    placeholder="e.g., Urgent NBA Accreditation / Department Review Meeting"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    required
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="override-purpose">
                    HOD Booking Purpose (optional, defaults to reason)
                  </label>
                  <input
                    id="override-purpose"
                    className="input"
                    placeholder="e.g., HOD Priority Session"
                    value={overridePurpose}
                    onChange={(e) => setOverridePurpose(e.target.value)}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.83rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={confirmChecked}
                    onChange={(e) => setConfirmChecked(e.target.checked)}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    I confirm marking faculty booking{' '}
                    <strong>{overrideModalItem.existingBooking.bookingCode}</strong> as{' '}
                    <code>OVERRIDDEN</code>, creating my <code>APPROVED</code> HOD booking inside a
                    MongoDB transaction, preserving both records, and notifying the faculty member.
                  </span>
                </label>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setOverrideModalItem(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-amber"
                  disabled={!confirmChecked || submittingOverride}
                >
                  {submittingOverride ? 'Executing Override...' : 'Confirm HOD Override'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {bookingDetailsModal && (
        <div className="modal-backdrop" role="presentation">
          <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="booking-details-title">
            <div className="modal-header">
              <div>
                <h3 id="booking-details-title">This classroom or lab is already booked</h3>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                  {bookingDetailsModal.resourceName} • {bookingDetailsModal.resourceCode}
                </div>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => setBookingDetailsModal(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="detail-box">
                <div><strong>Booking Code:</strong> {bookingDetailsModal.bookingCode}</div>
                <div><strong>Booked By:</strong> {bookingDetailsModal.facultyName || bookingDetailsModal.facultyId?.name || 'Faculty'} ({bookingDetailsModal.bookedByRole || 'FACULTY'})</div>
                {(bookingDetailsModal.facultyEmail || bookingDetailsModal.facultyId?.email) && (
                  <div><strong>Faculty Email:</strong> {bookingDetailsModal.facultyEmail || bookingDetailsModal.facultyId?.email}</div>
                )}
                <div><strong>Date:</strong> {bookingDetailsModal.bookingDate || bookingDate}</div>
                <div><strong>Booked Slot:</strong> {bookingDetailsModal.startTime} – {bookingDetailsModal.endTime}</div>
                {bookingDetailsModal.purpose && <div><strong>Purpose:</strong> {bookingDetailsModal.purpose}</div>}
              </div>
              <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>Choose another time or classroom to make a booking.</p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-primary" onClick={() => setBookingDetailsModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
