import React from 'react';
import { Bell, Check } from 'lucide-react';
import { api } from '../api/client';

export default function NotificationsView({ notifications, onRefresh }) {
  async function markRead(id) {
    try {
      await api.markNotificationRead(id);
      if (onRefresh) onRefresh();
    } catch {
      // Ignore transient error
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Bell size={20} color="#2563eb" />
          <h3>My Notifications ({notifications.length})</h3>
        </div>
      </div>

      {notifications.length === 0 ? (
        <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
          No notifications yet. Booking confirmations and HOD override alerts appear here.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notifications.map((n) => (
            <div
              key={n._id}
              className={`alert ${
                ['BOOKING_OVERRIDDEN', 'BOOKING_REJECTED'].includes(n.type) ? 'alert-warning' : 'alert-info'
              }`}
              style={{
                marginBottom: 0,
                justifyContent: 'space-between',
                opacity: n.isRead ? 0.72 : 1
              }}
            >
              <div>
                <div style={{ fontWeight: 700 }}>{n.title}</div>
                <div style={{ marginTop: 4 }}>{n.message}</div>
                <div style={{ fontSize: '0.75rem', marginTop: 6, opacity: 0.8 }}>
                  {new Date(n.createdAt).toLocaleString()}
                </div>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => markRead(n._id)}
                  style={{ flexShrink: 0 }}
                >
                  <Check size={14} />
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
