const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.MODE === 'development' ? 'http://localhost:4000/api' : '/api');

function getToken() {
  return localStorage.getItem('doctor_token');
}

function setToken(token) {
  localStorage.setItem('doctor_token', token);
}

function clearToken() {
  localStorage.removeItem('doctor_token');
}

async function request(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    clearToken();
    return null;
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Request failed');
  }
  return data;
}

export async function register(credentials) {
  const data = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(credentials)
  });
  setToken(data.token);
  return data.user;
}

export async function login(credentials) {
  const data = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials)
  });
  setToken(data.token);
  return data.user;
}

export async function getProfile() {
  try {
    return await request('/profile');
  } catch (err) {
    return null;
  }
}

export async function getAppointments() {
  return await request('/appointments');
}

export async function searchDoctors(query) {
  const encoded = encodeURIComponent(query || '');
  return await request(`/doctors?q=${encoded}`);
}

export async function getDoctorAvailability(doctorId, date) {
  return await request(`/doctors/${doctorId}/availability?date=${encodeURIComponent(date)}`);
}

export async function bookAppointment(payload) {
  return await request('/appointments', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function cancelAppointment(id) {
  return await request(`/appointments/${id}`, {
    method: 'DELETE'
  });
}

export function signOut() {
  clearToken();
}
