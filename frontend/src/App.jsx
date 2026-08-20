import { Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import AuthPage from './components/AuthPage';
import Dashboard from './components/Dashboard';
import ProtectedRoute from './components/ProtectedRoute';
import { getProfile } from './api';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadUser() {
      const profile = await getProfile();
      setUser(profile || null);
      setLoading(false);
    }
    loadUser();
  }, []);

  if (loading) return <div className="loading-shell">Loading your clinic dashboard...</div>;

  return (
    <div className="page-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">DB</span>
          <div>
            <strong>DocBook</strong>
            <p>Book Your Doctor Appointment</p>
          </div>
        </div>
      </header>
      <main className="app-main">
        <Routes>
          <Route path="/" element={<Navigate to={user ? '/dashboard' : '/auth'} />} />
          <Route path="/auth" element={<AuthPage onAuth={setUser} />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute user={user}>
                <Dashboard user={user} onSignOut={() => setUser(null)} />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
