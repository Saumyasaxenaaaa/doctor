import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { login, register } from '../api';

const initialForm = { name: '', email: '', password: '', role: 'user', specialization: '', phone: '', roleCode: '' };

export default function AuthPage({ onAuth }) {
  const [isRegister, setIsRegister] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    if (form.password && form.password.length < 8) {
      setError('Password must be at least 8 characters long');
      setSubmitting(false);
      return;
    }

    try {
      const method = isRegister ? register : login;
      const credentials = isRegister
        ? { name: form.name, email: form.email, password: form.password, role: form.role, specialization: form.specialization, phone: form.phone, roleCode: form.roleCode }
        : { email: form.email, password: form.password };
      const user = await method(credentials);
      // mark newly registered users so dashboard shows a simple "Welcome"
      if (isRegister) {
        localStorage.setItem('just_registered', 'true');
      } else {
        localStorage.removeItem('just_registered');
      }
      onAuth(user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    // Clear any pre-filled values when the auth page loads
    setForm(initialForm);
  }, []);

  const toggleRegister = () => {
    setIsRegister((s) => !s);
    setForm(initialForm);
    setError('');
  };

  return (
    <div className="panel auth-panel">
      <div className="panel-head">
        <h1>{isRegister ? 'Create Account' : 'Welcome Back'}</h1>
        <p>{isRegister ? 'Register for appointment access' : 'Login to manage your bookings'}</p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} autoComplete="off">
        {/* Hidden fields to discourage browser autofill of visible inputs */}
        <input type="text" name="fake-username" autoComplete="username" style={{ display: 'none' }} />
        <input type="password" name="fake-password" autoComplete="new-password" style={{ display: 'none' }} />
        {isRegister && (
          <label>
            Name
            <input name="name" value={form.name} onChange={handleChange} required placeholder="Your name" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" value={form.email} onChange={handleChange} required placeholder="email@example.com" autoComplete="off" />
        </label>
        <label>
          Password
          <input name="password" type="password" value={form.password} onChange={handleChange} required minLength={8} placeholder="Minimum 8 characters" autoComplete="new-password" />
        </label>
        {isRegister && (
          <>
            <label>
              Account type
              <select name="role" value={form.role} onChange={handleChange}>
                <option value="user">Patient</option>
                <option value="doctor">Doctor</option>
              </select>
            </label>
            {form.role === 'doctor' && (
              <>
                <label>
                  Specialization
                  <input name="specialization" value={form.specialization} onChange={handleChange} placeholder="Dermatology, Cardiology, etc." />
                </label>
                <label>
                  Doctor code
                  <input name="roleCode" value={form.roleCode} onChange={handleChange} placeholder="Enter registration code" />
                </label>
              </>
            )}
            <label>
              Phone (optional)
              <input name="phone" value={form.phone} onChange={handleChange} placeholder="+1555..." />
            </label>
          </>
        )}

        {error && <div className="alert">{error}</div>}
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Submitting...' : isRegister ? 'Register' : 'Login'}
        </button>
      </form>

      <div className="auth-switch">
        <span>{isRegister ? 'Already have an account?' : 'New to DocBook?'}</span>
        <button type="button" className="text-button" onClick={toggleRegister}>
          {isRegister ? 'Login instead' : 'Register now'}
        </button>
      </div>
    </div>
  );
}
