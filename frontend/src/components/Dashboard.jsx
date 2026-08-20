import { useState, useEffect, useMemo } from 'react';
import {
  getAppointments,
  bookAppointment,
  cancelAppointment,
  signOut,
  searchDoctors,
  getDoctorAvailability,
} from '../api';

const initialForm = { doctorId: '', service: '', date: '', time: '', notes: '' };
const services = ['General checkup', 'Dermatology', 'Dental care', 'Cardiology', 'Nutrition'];
const featureCards = [
  {
    title: 'Appointment reminders',
    detail: 'Receive SMS or email reminders before your visit.',
  },
  {
    title: 'Doctor preparation tips',
    detail: 'See what to bring and how to prepare for your appointment.',
  },
  {
    title: 'Easy rescheduling',
    detail: 'Quickly change the date or time if your schedule shifts.',
  },
];

export default function Dashboard({ user, onSignOut }) {
  const [justRegistered, setJustRegistered] = useState(false);
  const [appointments, setAppointments] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [availability, setAvailability] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const todayIso = new Date().toISOString().split('T')[0];

  function formatTime24to12(time24) {
    if (!time24) return '';
    const [hhStr, mm] = time24.split(':');
    let hh = parseInt(hhStr, 10);
    const period = hh >= 12 ? 'P.M.' : 'A.M.';
    hh = hh % 12;
    if (hh === 0) hh = 12;
    return `${hh}:${mm} ${period}`;
  }

  useEffect(() => {
    async function loadAppointments() {
      try {
        const data = await getAppointments();
        setAppointments(data || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    loadAppointments();
    if (user.role === 'user') {
      loadDoctors('');
    }

    // show a simple Welcome message for users who just registered
    const flag = localStorage.getItem('just_registered') === 'true';
    if (flag) {
      setJustRegistered(true);
      // clear the flag so subsequent visits show 'Welcome back'
      localStorage.removeItem('just_registered');
    }
  }, [user.role]);

  const canceledAppointments = appointments.filter((a) => a.status === 'Canceled');

  const loadDoctors = async (query = '') => {
    setSearchError('');
    try {
      const doctors = await searchDoctors(query);
      setDoctors(doctors || []);
    } catch (err) {
      setSearchError(err.message);
    }
  };

  const handleDoctorSearch = async (event) => {
    event.preventDefault();
    await loadDoctors(searchTerm);
  };

  const handleDoctorSelect = (doctor) => {
    setSelectedDoctor(doctor);
    setForm((state) => ({ ...state, doctorId: doctor.id, date: '', time: '' }));
    setAvailability([]);
    setError('');
    setSuccess('');
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((state) => ({ ...state, [name]: value }));
    if (name === 'date') {
      setForm((state) => ({ ...state, time: '' }));
      setAvailability([]);
    }
  };

  const handleDateBlur = async () => {
    if (!selectedDoctor || !form.date) return;
    setAvailabilityLoading(true);
    setError('');
    try {
      const result = await getDoctorAvailability(selectedDoctor.id, form.date);
      const avail = result.availableSlots || [];
      setAvailability(avail);

      // If the user just registered and is booking for today, auto-select the next available slot
      if (justRegistered && form.date === todayIso && avail.length > 0) {
        setForm((state) => ({ ...state, time: avail[0].time }));
        // clear the flag so this only happens once
        setJustRegistered(false);
      }
    } catch (err) {
      setError(err.message);
      setAvailability([]);
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const handleSlotSelect = (slot) => {
    if (!slot.available) return;
    setForm((state) => ({ ...state, time: slot.time }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (user.role !== 'user') {
      setError('Only patients can book appointments from this page.');
      return;
    }

    try {
      const appointment = await bookAppointment(form);
      setAppointments((current) => [appointment, ...current]);
      // mark the booked slot as unavailable in availability grid
      setAvailability((prev) => prev.map((s) => (s.time === appointment.time ? { ...s, available: false } : s)));
      setForm(initialForm);
      setSelectedDoctor(null);
      setAvailability([]);
      setSuccess('Appointment booked successfully! A confirmation was sent if email/SMS is enabled.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCancel = async (id) => {
    setError('');
    setSuccess('');
    try {
      await cancelAppointment(id);
      setAppointments((current) => current.filter((item) => item.id !== id));
      setSuccess('Appointment canceled');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSignOut = () => {
    signOut();
    onSignOut();
  };

  const patientAppointmentItems = useMemo(() => {
    return appointments.map((appointment) => ({
      ...appointment,
      doctorName: appointment.doctorId?.name || 'Unknown doctor',
      doctorSpecialty: appointment.doctorId?.specialization || 'General',
    }));
  }, [appointments]);

  const doctorAppointmentItems = useMemo(() => appointments, [appointments]);

  return (
    <div className="dashboard-shell">
      <section className="welcome-card">
        <div>
          <p className="eyebrow">{justRegistered ? `Welcome, ${user.name}` : `Welcome back, ${user.name}`}</p>
          <h1>{user.role === 'doctor' ? 'Doctor dashboard' : 'Patient dashboard'}</h1>
          <p>
            {user.role === 'doctor'
              ? 'View your upcoming patient appointments and manage your schedule.'
              : 'Search doctors, check availability, and book your appointment securely.'}
          </p>
        </div>
        <button className="btn btn-secondary" onClick={handleSignOut}>
          Sign out
        </button>
      </section>

      {user.role === 'user' && canceledAppointments.length > 0 && (
        <div className="panel">
          <div className="panel-head">
            <h3>Appointment updates</h3>
          </div>
          {canceledAppointments.map((appt) => (
            <div key={appt.id} className="alert alert-error" style={{ marginTop: 12 }}>
              Your appointment on {appt.date} at {formatTime24to12(appt.time)} with {appt.doctorId?.name || 'the doctor'} was cancelled by the doctor.
            </div>
          ))}
        </div>
      )}

      {user.role === 'user' && (
        <section className="grid-layout">
          <div className="panel">
            <div className="panel-head">
              <h2>Find a doctor</h2>
              <p>Search by name, specialty, or location.</p>
            </div>
            <form className="search-form" onSubmit={handleDoctorSearch}>
              <label>
                Search doctors
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="e.g. Cardiology, Dermatology, Dr. Patel"
                />
              </label>
              <button className="btn btn-secondary" type="submit">
                Search
              </button>
            </form>
            {searchError && <div className="alert alert-error">{searchError}</div>}
            <div className="doctor-list">
              {doctors.length === 0 ? (
                <p className="empty-state">No doctors matched your search yet.</p>
              ) : (
                doctors.map((doctor) => (
                  <div className="doctor-card" key={doctor.id}>
                    <div>
                      <h3>{doctor.name}</h3>
                      <p>{doctor.specialization}</p>
                      <p>{doctor.email}</p>
                    </div>
                    <button
                      className={`btn ${selectedDoctor?.id === doctor.id ? 'btn-primary' : 'btn-secondary'}`}
                      type="button"
                      onClick={() => handleDoctorSelect(doctor)}
                    >
                      {selectedDoctor?.id === doctor.id ? 'Selected' : 'Select'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <h2>Book an appointment</h2>
              <p>Confirm the date, time, and doctor for your visit.</p>
            </div>
            <form className="appointment-form" onSubmit={handleSubmit}>
              <label>
                Selected doctor
                <input value={selectedDoctor ? `${selectedDoctor.name} — ${selectedDoctor.specialization}` : ''} readOnly placeholder="Choose a doctor first" />
              </label>
              <label>
                Service
                <select name="service" value={form.service} onChange={handleChange} required>
                  <option value="">Select service</option>
                  {services.map((service) => (
                    <option key={service} value={service}>{service}</option>
                  ))}
                </select>
              </label>
              <label>
                Date
                <input name="date" type="date" value={form.date} onChange={handleChange} onBlur={handleDateBlur} required disabled={!selectedDoctor} min={todayIso} />
              </label>
              <label>
                Selected slot
                <input name="time" type="text" value={form.time ? formatTime24to12(form.time) : ''} readOnly placeholder="Select an available slot" required />
              </label>
              {form.date && selectedDoctor && (
                <div className="slot-grid">
                  {availabilityLoading ? (
                    <p>Checking availability…</p>
                  ) : availability.length === 0 ? (
                    <p className="empty-state">Choose a doctor and date to see open slots.</p>
                  ) : (
                    availability.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        className={`slot-button ${form.time === slot.time ? 'selected' : ''}`}
                        disabled={!slot.available}
                        onClick={() => handleSlotSelect(slot)}
                      >
                          <span>{formatTime24to12(slot.time)}</span>
                        <small>{slot.available ? 'Available' : 'Booked'}</small>
                      </button>
                    ))
                  )}
                </div>
              )}
              <label>
                Notes
                <textarea name="notes" value={form.notes} onChange={handleChange} placeholder="Share symptoms or questions" />
              </label>
              {error && <div className="alert alert-error">{error}</div>}
              {success && <div className="alert alert-success">{success}</div>}
              <button className="btn btn-primary" type="submit" disabled={!selectedDoctor || !form.date || !form.time}>
                Book appointment
              </button>
            </form>
          </div>
        </section>
      )}

      <section className="grid-layout">
        <div className="panel full-width">
          <div className="panel-head">
            <h2>{user.role === 'doctor' ? 'Your patient appointments' : 'Your upcoming appointments'}</h2>
            <p>{user.role === 'doctor' ? 'Manage the patients scheduled with you.' : 'Review and cancel bookings as needed.'}</p>
          </div>
          {loading ? (
            <p>Loading appointments...</p>
          ) : appointments.length === 0 ? (
            <p className="empty-state">No appointments scheduled yet.</p>
          ) : (
            <div className="appointment-list">
              {user.role === 'doctor'
                ? doctorAppointmentItems.map((appointment) => (
                    <div className="appointment-card" key={appointment.id}>
                      <div>
                        <span className="chip">{appointment.service}</span>
                        <h3>{appointment.date} · {formatTime24to12(appointment.time)}</h3>
                        <p>Patient: {appointment.patientId?.name || 'Unknown'}</p>
                        <p>{appointment.patientId?.email}</p>
                        <p>{appointment.notes || 'No notes provided'}</p>
                      </div>
                      <button className="text-button danger" onClick={() => handleCancel(appointment.id)}>
                        Cancel
                      </button>
                    </div>
                  ))
                : patientAppointmentItems.map((appointment) => (
                    <div className={`appointment-card ${appointment.status === 'Canceled' ? 'canceled' : ''}`} key={appointment.id}>
                      <div>
                        <span className={`chip ${appointment.status === 'Canceled' ? 'canceled' : ''}`}>{appointment.service}</span>
                        <h3>{appointment.date} · {formatTime24to12(appointment.time)}</h3>
                        <p>Doctor: {appointment.doctorName}</p>
                        <p>{appointment.doctorSpecialty}</p>
                        <p>{appointment.notes || 'No notes provided'}</p>
                        {appointment.status === 'Canceled' && (
                          <p style={{ marginTop: 8, color: 'var(--danger)', fontWeight: 700 }}>This appointment was cancelled by the doctor.</p>
                        )}
                      </div>
                      {appointment.status !== 'Canceled' ? (
                        <button className="text-button danger" onClick={() => handleCancel(appointment.id)}>
                          Cancel
                        </button>
                      ) : (
                        <div style={{ minWidth: 96, textAlign: 'right', color: 'var(--muted)' }}>
                          <small>Cancelled</small>
                        </div>
                      )}
                    </div>
                  ))}
            </div>
          )}
        </div>
      </section>

      {user.role === 'user' && (
        <section className="feature-suite">
          <div className="suite-head">
            <h2>More features after booking</h2>
            <p>Use these tools to prepare, manage reminders, and update your visit.</p>
          </div>
          <div className="feature-grid">
            {featureCards.map((feature) => (
              <div className="feature-card" key={feature.title}>
                <h3>{feature.title}</h3>
                <p>{feature.detail}</p>
                <button className="btn btn-secondary btn-small">Explore</button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
