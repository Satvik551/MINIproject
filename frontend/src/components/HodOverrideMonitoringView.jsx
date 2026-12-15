import React, { useState, useEffect } from 'react';
import { ShieldAlert, RefreshCw, Eye } from 'lucide-react';
import { api } from '../api/client';

export default function HodOverrideMonitoringView() {
  const [overrides, setOverrides] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function loadOverrides() {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminOverrides();
      setOverrides(res.overrides || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverrides();
  }, []);

  return (
    <div>
      <div
        className="dashboard-card card-3d glow-border"
        style={{
          padding: 20,
          marginBottom: 20,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="gradient-ring">
            <div className="gradient-ring-inner">
              <ShieldAlert size={19} />
            </div>
          </div>
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>HOD Override Monitoring</h2>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
              <Eye size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Read-only audit log of all faculty booking overrides executed by HOD.
            </div>
          </div>
        </div>

        <button type="button" className="btn btn-outline" onClick={loadOverrides} disabled={loading}>
          <RefreshCw size={15} />
          {loading ? 'Refreshing...' : 'Refresh Audit Log'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="dashboard-card card-3d" style={{ padding: 20 }}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Faculty Name</th>
                <th>HOD Name</th>
                <th>Resource</th>
                <th>Booking Date</th>
                <th>Time Interval</th>
                <th>Override Reason</th>
                <th>Original Booking Status</th>
                <th>New Booking Status</th>
                <th>Override Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {overrides.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>
                    No HOD override records found yet. When an HOD overrides a faculty booking, full audit details appear here.
                  </td>
                </tr>
              )}
              {overrides.map((ov) => (
                <tr key={ov.id}>
                  <td>
                    <strong>{ov.facultyName}</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{ov.facultyId}</div>
                  </td>
                  <td>
                    <strong>{ov.hodName}</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{ov.hodId}</div>
                  </td>
                  <td>
                    <strong>{ov.resource}</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{ov.resourceType}</div>
                  </td>
                  <td>{ov.bookingDate}</td>
                  <td>{ov.timeInterval}</td>
                  <td>{ov.overrideReason}</td>
                  <td>
                    <span className="badge badge-override">{ov.originalBookingStatus}</span>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 3 }}>
                      {ov.originalBookingCode}
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-free">{ov.newBookingStatus}</span>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 3 }}>
                      {ov.newBookingCode}
                    </div>
                  </td>
                  <td>{new Date(ov.overrideTimestamp).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
