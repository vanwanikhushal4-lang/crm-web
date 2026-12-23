import { useSyncExternalStore } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import SalesManagerDashboard from './pages/SalesManagerDashboard';
import { getRoleHome } from './utils/roleHome';

function subscribeToSession(onChange) {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}

function hasAdminSession() {
  const role = localStorage.getItem('role') || localStorage.getItem('roleType');
  return Boolean(localStorage.getItem('jwtToken')) && getRoleHome(role) === '/admin';
}

function AdminRoute() {
  const isAdmin = useSyncExternalStore(subscribeToSession, hasAdminSession);
  if (!isAdmin) return <Navigate to="/login" replace state={{ adminSignIn: true }} />;
  return <AdminDashboard />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/admin/*" element={<AdminRoute />} />
        <Route path="/sales/*" element={<SalesManagerDashboard />} />
        <Route path="/outsider/*" element={<SalesManagerDashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
