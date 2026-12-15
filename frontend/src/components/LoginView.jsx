import React, { useState } from 'react';
import { Building2, ShieldCheck, CalendarCheck2, Layers, LogIn } from 'lucide-react';
import { api } from '../api/client';

const DEMO_ACCOUNTS = [
  {
    label: 'HOD (CSE)',
    name: 'Dr. Rajeshwari Kulkarni',
    email: 'hod.cse@roomsync.demo',
    role: 'HOD'
  },
  {
    label: 'Faculty A',
    name: 'Prof. Arvind Deshmukh',
    email: 'arvind.deshmukh@roomsync.demo',
    role: 'FACULTY'
  },
  {
    label: 'Faculty B',
    name: 'Faculty',
    email: 'niyasnadaf@gmail.com',
    role: 'FACULTY'
  },
  {
    label: 'Faculty C',
    name: 'Faculty',
    email: 'satvikpc217@gmail.com',
    role: 'FACULTY'
  },
  {
    label: 'Admin',
    name: 'System Administrator',
    email: 'admin@roomsync.demo',
    role: 'ADMIN'
  },
  {
    label: 'Student (5A)',
    name: 'Demo Student 001',
    email: 'student001.cse5a@roomsync.demo',
    role: 'STUDENT'
  }
];

export default function LoginView({ onLoginSuccess, health }) {
  const [email, setEmail] = useState('hod.cse@roomsync.demo');
  const [password, setPassword] = useState('RoomSync@Demo123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(email, password);
      onLoginSuccess(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-hero">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
            <div className="brand-logo">
              <Building2 size={22} />
            </div>
            <div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800 }}> Classroom &amp; Laboratory Booking System</div>
              <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
              </div>
            </div>
          </div>

          <h1 style={{ fontSize: '2.4rem', lineHeight: 1.18, marginBottom: 18 }}>
            Smart Academic Space Scheduling with   Priority Control.
          </h1>
          <p style={{ color: '#cbd5e1', fontSize: '1.02rem', lineHeight: 1.65, maxWidth: 520 }}>
            Real-time room and laboratory availability for <strong>CSE</strong>,
            powered by MongoDB Atlas atomic conflict detection
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 14,
              marginTop: 34,
              maxWidth: 540
            }}
          >
            <div
              style={{
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 14,
                padding: 16
              }}
            >
              <CalendarCheck2 size={20} color="#34d399" />
              <div style={{ fontWeight: 700, marginTop: 10 }}> Free ClassRooms</div>
              <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: 4 }}>
                Dynamic checks distinguish free rooms from timetable &amp; maintenance locks.
              </div>
            </div>
            <div
              style={{
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 14,
                padding: 16
              }}
            >
              <ShieldCheck size={20} color="#fbbf24" />
              <div style={{ fontWeight: 700, marginTop: 10 }}> Priority Override</div>
              <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: 4 }}>
                Transactional overrides preserve faculty records and trigger instant alerts.
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.84rem', color: '#94a3b8' }}>
          <Layers size={16} />
          <span>
            Database: <strong>{health?.database?.database || 'Classrooms'}</strong> (
            {health?.status === 'OK' ? 'MongoDB Atlas Connected' : 'Awaiting Backend/Atlas Connection'})
          </span>
        </div>
      </div>

      <div className="login-card-wrap">
        <div className="login-card">
          <h2 style={{ fontSize: '1.5rem', marginBottom: 6 }}>Sign in to RoomSync</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: 0, marginBottom: 20 }}>
            Authenticate via Express API (no database credentials in browser).
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="login-email">
                Email Address
              </label>
              <input
                id="login-email"
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button className="btn btn-primary" type="submit" disabled={loading} style={{ marginTop: 4 }}>
              <LogIn size={16} />
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              Quick Fill Demo Accounts (Password: <code>RoomSync@Demo123</code>)
            </div>
            <div className="demo-accounts-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="demo-account-btn"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('RoomSync@Demo123');
                  }}
                >
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {acc.label}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{acc.name}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
