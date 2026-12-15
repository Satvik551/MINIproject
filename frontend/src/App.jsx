import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  LayoutGrid,
  History,
  CalendarDays,
  Users,
  Bell,
  LogOut,
  DoorOpen,
  FlaskConical,
  GraduationCap,
  Cpu,
  ShieldCheck,
  ShieldAlert
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api/client';
import LoginView from './components/LoginView.jsx';
import AvailabilityFinder from './components/AvailabilityFinder.jsx';
import BookingsView from './components/BookingsView.jsx';
import TimetableView from './components/TimetableView.jsx';
import DirectoryView from './components/DirectoryView.jsx';
import NotificationsView from './components/NotificationsView.jsx';
import EngineExecutionCenter from './components/EngineExecutionCenter.jsx';
import AdminDashboardView from './components/AdminDashboardView.jsx';
import HodOverrideMonitoringView from './components/HodOverrideMonitoringView.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState('availability');
  const [health, setHealth] = useState(null);
  const [overview, setOverview] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const loadHealthAndOverview = useCallback(async () => {
    try {
      const h = await api.health();
      setHealth(h);
    } catch {
      setHealth({ status: 'DEGRADED', database: { status: 'disconnected', database: 'roomsync' } });
    }

    try {
      const ov = await api.getAcademicOverview();
      setOverview(ov);
    } catch {
      // Backend or DB not yet connected
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const res = await api.getMyNotifications();
      setNotifications(res.notifications || []);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    async function bootstrap() {
      await loadHealthAndOverview();
      const token = getStoredToken();
      if (token) {
        try {
          const meRes = await api.me();
          setUser(meRes.user);
          if (meRes.user.role === 'STUDENT') {
            setActiveTab('timetable');
          }
          await loadNotifications();
        } catch {
          setStoredToken('');
        }
      }
      setAuthReady(true);
    }
    bootstrap();
  }, [loadHealthAndOverview, loadNotifications]);

  function handleLoginSuccess(loginData) {
    setStoredToken(loginData.token);
    setUser(loginData.user);
    setActiveTab(loginData.user.role === 'STUDENT' ? 'timetable' : 'availability');
    loadHealthAndOverview();
    loadNotifications();
  }

  function handleLogout() {
    setStoredToken('');
    setUser(null);
    setNotifications([]);
    setActiveTab('availability');
  }

  function handleBookingUpdated() {
    setRefreshCounter((c) => c + 1);
    loadNotifications();
    loadHealthAndOverview();
  }

  if (!authReady) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#475569' }}>
        Initializing RoomSync...
      </div>
    );
  }

  if (!user) {
    return <LoginView onLoginSuccess={handleLoginSuccess} health={health} />;
  }

  const isStudent = user.role === 'STUDENT';
  const isAdminOrHod = ['ADMIN', 'HOD'].includes(user.role);

  const navItems = isStudent
    ? [{ id: 'timetable', label: 'Division Timetable', icon: CalendarDays }]
    : [
        { id: 'availability', label: 'Availability & Booking', icon: LayoutGrid },
        { id: 'bookings', label: 'Bookings & Overrides', icon: History },
        { id: 'timetable', label: 'Weekly Timetable', icon: CalendarDays },
        { id: 'directory', label: 'Academic Directory', icon: Users },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'engines', label: 'Engine Execution Center', icon: Cpu },
        ...(isAdminOrHod
          ? [
              { id: 'admin', label: 'Admin Dashboard', icon: ShieldCheck },
              { id: 'override-monitor', label: 'HOD Override Monitor', icon: ShieldAlert }
            ]
          : [])
      ];

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const counts = overview?.counts;
  const dbOk = health?.status === 'OK';

  return (
    <div className="app-shell">
      <div className="ambient-bg" aria-hidden="true">
        <div className="ambient-orb ambient-orb-1" />
        <div className="ambient-orb ambient-orb-2" />
      </div>

      <aside className="sidebar">
        <div className="brand-box">
          <div className="gradient-ring">
            <div className="gradient-ring-inner">
              <Building2 size={20} />
            </div>
          </div>
          <div>
            <div className="brand-title">RoomSync</div>
            <div className="brand-subtitle">CSE</div>
          </div>
        </div>

        <div className="nav-section-label">Workspace</div>
        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                <span className="nav-btn-left">
                  <Icon size={17} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadCount > 0 && (
                  <span className="nav-badge">{unreadCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="db-pill">
            <span className={`dot ${dbOk ? 'ok' : 'warn'}`} />
            <div>
              <div style={{ fontWeight: 700, color: '#fff' }}>
                Atlas: {health?.database?.database || 'roomsync'}
              </div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                {dbOk ? 'Connected' : 'Check backend/.env'}
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <h1>
              {navItems.find((n) => n.id === activeTab)?.label || 'RoomSync Dashboard'}
            </h1>
            <div className="topbar-meta">
              {overview?.division
                ? `${overview.division.department} • ${overview.division.semesterLabel} • ${overview.division.name} (${overview.division.divisionCode})`
                : 'Single Division CSE 5th Semester Booking Portal'}
            </div>
          </div>

          <div className="topbar-right">
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 700 }}>{user.name}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{user.email}</div>
            </div>
            <span className={`role-badge role-${user.role}`}>{user.role}</span>
            <button type="button" className="btn btn-outline" onClick={handleLogout}>
              <LogOut size={15} />
              Sign Out
            </button>
          </div>
        </header>

        <main className="content-wrap">
          {/* 3D Animated KPI Summary Strip (non-engine views) */}
          {counts && !['engines', 'admin', 'override-monitor'].includes(activeTab) && !isStudent && (
            <div className="kpi-grid perspective-container">
              <div className="kpi-card dashboard-card card-3d hover-lift glow-border">
                <div className="kpi-header">
                  <span>Initially Free Classrooms</span>
                  <DoorOpen size={17} color="#059669" />
                </div>
                <div className="kpi-value">
                  {counts.initiallyFreeClassrooms} / {counts.classrooms}
                </div>
                <div className="kpi-foot">ROOM-101, ROOM-102, ROOM-103 free by default</div>
              </div>

              <div className="kpi-card dashboard-card card-3d hover-lift glow-border">
                <div className="kpi-header">
                  <span>Laboratories</span>
                  <FlaskConical size={17} color="#2563eb" />
                </div>
                <div className="kpi-value">{counts.laboratories}</div>
                <div className="kpi-foot">LAB-201 through LAB-205 (CSE Block)</div>
              </div>

              <div className="kpi-card dashboard-card card-3d hover-lift glow-border">
                <div className="kpi-header">
                  <span>Division Cohort</span>
                  <GraduationCap size={17} color="#4f46e5" />
                </div>
                <div className="kpi-value">{counts.students}</div>
                <div className="kpi-foot">
                  {counts.faculty} Faculty • {counts.subjects} Subjects
                </div>
              </div>

              <div className="kpi-card dashboard-card card-3d hover-lift glow-border">
                <div className="kpi-header">
                  <span>Weekly Timetable</span>
                  <CalendarDays size={17} color="#d97706" />
                </div>
                <div className="kpi-value">{counts.timetableSlots}</div>
                <div className="kpi-foot">Protected official schedule slots</div>
              </div>
            </div>
          )}

          {activeTab === 'availability' && !isStudent && (
            <AvailabilityFinder currentUser={user} onBookingUpdated={handleBookingUpdated} />
          )}
          {activeTab === 'bookings' && !isStudent && (
            <BookingsView currentUser={user} refreshTrigger={refreshCounter} />
          )}
          {activeTab === 'timetable' && <TimetableView />}
          {activeTab === 'directory' && !isStudent && <DirectoryView />}
          {activeTab === 'notifications' && !isStudent && (
            <NotificationsView notifications={notifications} onRefresh={loadNotifications} />
          )}
          {activeTab === 'engines' && !isStudent && <EngineExecutionCenter />}
          {activeTab === 'admin' && isAdminOrHod && <AdminDashboardView currentUser={user} />}
          {activeTab === 'override-monitor' && isAdminOrHod && <HodOverrideMonitoringView />}
        </main>
      </div>
    </div>
  );
}
