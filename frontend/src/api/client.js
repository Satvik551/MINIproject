const API_BASE = '/api';

export function getStoredToken() {
  return localStorage.getItem('roomsync_token') || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('roomsync_token', token);
  } else {
    localStorage.removeItem('roomsync_token');
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    error.details = data.details || null;
    throw error;
  }

  return data;
}

export const api = {
  health: () => request('/health'),
  login: (email, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    }),
  me: () => request('/auth/me'),
  getAcademicOverview: () => request('/academic/overview'),
  getStudents: () => request('/academic/students'),
  getFaculty: () => request('/academic/faculty'),
  getSubjects: () => request('/academic/subjects'),
  getTimetable: (dayOfWeek) =>
    request(`/academic/timetable${dayOfWeek ? `?dayOfWeek=${encodeURIComponent(dayOfWeek)}` : ''}`),
  getClassrooms: () => request('/resources/classrooms'),
  getLaboratories: () => request('/resources/laboratories'),
  checkAvailability: ({ resourceType, resourceId, bookingDate, startTime, endTime }) => {
    const params = new URLSearchParams({
      resourceType,
      bookingDate,
      startTime,
      endTime
    });
    if (resourceId) params.set('resourceId', resourceId);
    return request(`/resources/availability?${params.toString()}`);
  },
  getBookings: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    const qs = params.toString();
    return request(`/bookings${qs ? `?${qs}` : ''}`);
  },
  createBooking: (payload) =>
    request('/bookings', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  overrideBooking: (bookingId, payload) =>
    request(`/bookings/${bookingId}/override`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  getMyNotifications: () => request('/bookings/notifications/my'),
  markNotificationRead: (id) =>
    request(`/bookings/notifications/${id}/read`, {
      method: 'PATCH'
    }),
  getOverrides: () => request('/bookings/overrides'),

  // Admin Dashboard & HOD Override Monitoring
  getAdminOverview: () => request('/admin/overview'),
  getAdminOverrides: () => request('/admin/overrides'),
  getAdminLogs: () => request('/admin/logs'),
  createStudent: (payload) =>
    request('/admin/students', { method: 'POST', body: JSON.stringify(payload) }),
  createFaculty: (payload) =>
    request('/admin/faculty', { method: 'POST', body: JSON.stringify(payload) }),
  createClassroom: (payload) =>
    request('/admin/classrooms', { method: 'POST', body: JSON.stringify(payload) }),
  createLaboratory: (payload) =>
    request('/admin/laboratories', { method: 'POST', body: JSON.stringify(payload) }),
  updateClassroom: (id, payload) =>
    request(`/admin/classrooms/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  updateLaboratory: (id, payload) =>
    request(`/admin/laboratories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Engine Execution Center (OS, DSA, DBMS)
  runEngineTests: (scope = 'ALL') =>
    request('/engines/tests/run', { method: 'POST', body: JSON.stringify({ scope }) }),
  getEngineTestHistory: () => request('/engines/tests/history'),

  // OS Engine (4 Features)
  osScheduling: (payload) =>
    request('/engines/os/scheduling', { method: 'POST', body: JSON.stringify(payload) }),
  osSynchronization: (payload) =>
    request('/engines/os/synchronization', { method: 'POST', body: JSON.stringify(payload) }),
  osResources: (payload) =>
    request('/engines/os/resources', { method: 'POST', body: JSON.stringify(payload) }),
  osDeadlock: (payload) =>
    request('/engines/os/deadlock', { method: 'POST', body: JSON.stringify(payload) }),

  // DSA Engine (4 Features)
  dsaQueues: (payload) =>
    request('/engines/dsa/queues', { method: 'POST', body: JSON.stringify(payload) }),
  dsaHashMap: (payload) =>
    request('/engines/dsa/hashmap', { method: 'POST', body: JSON.stringify(payload) }),
  dsaGraph: (payload) =>
    request('/engines/dsa/graph', { method: 'POST', body: JSON.stringify(payload) }),
  dsaIntervals: (payload) =>
    request('/engines/dsa/intervals', { method: 'POST', body: JSON.stringify(payload) }),

  // DBMS Engine (4 Features: Atomicity, Consistency, Isolation, Indexing & Query Optimization)
  dbmsAtomicity: (payload) =>
    request('/engines/dbms/atomicity', { method: 'POST', body: JSON.stringify(payload) }),
  dbmsConsistency: (payload) =>
    request('/engines/dbms/consistency', { method: 'POST', body: JSON.stringify(payload) }),
  dbmsIsolation: (payload) =>
    request('/engines/dbms/isolation', { method: 'POST', body: JSON.stringify(payload) }),
  dbmsIndexing: (payload) =>
    request('/engines/dbms/indexing', { method: 'POST', body: JSON.stringify(payload) })
};
