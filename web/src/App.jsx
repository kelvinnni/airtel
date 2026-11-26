import { Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { LayoutDashboard, CheckCircle, XCircle, FileText, LogOut, ClipboardList } from 'lucide-react';
import logo from './assets/logo.png';

// Pages
import Login from './pages/Login';
import Prompt from './pages/Prompt';
import Bills from './pages/Bills';
import Collections from './pages/Collections';
import Failed from './pages/Failed';
import Audit from './pages/Audit';

export default function App() {
  const { user, logout } = useAuth();
  const location = useLocation();

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      {/* Header */}
      <header style={{ backgroundColor: 'var(--brand-red)', padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'white', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ backgroundColor: 'white', padding: '4px', borderRadius: '8px' }}>
            <img src={logo} alt="Logo" style={{ height: '32px', display: 'block' }} />
          </div>
          <h1 style={{ fontSize: '18px', fontWeight: 'bold' }}>Airtel Collections</h1>
        </div>
        <button onClick={logout} style={{ background: 'transparent', border: 'none', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
          <LogOut size={16} /> Logout
        </button>
      </header>

      {/* Main Content Area */}
      <main style={{ flex: 1, padding: '16px', paddingBottom: '90px', maxWidth: '800px', margin: '0 auto', width: '100%' }}>
        <Routes>
          <Route path="/" element={<Navigate to="/prompt" replace />} />
          <Route path="/prompt" element={<Prompt />} />
          <Route path="/bills" element={<Bills />} />
          <Route path="/collections" element={<Collections />} />
          <Route path="/failed" element={<Failed />} />
          <Route path="/audit" element={<Audit />} />
        </Routes>
      </main>

      {/* Bottom Navigation / Footer */}
      <footer style={{ position: 'fixed', bottom: 0, left: 0, right: 0, backgroundColor: 'white', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-around', padding: '12px 0', zIndex: 10 }}>
        <NavItem to="/prompt" icon={<LayoutDashboard size={22} />} label="Prompt" active={location.pathname === '/prompt'} />
        <NavItem to="/bills" icon={<ClipboardList size={22} />} label="Bills" active={location.pathname === '/bills'} />
        <NavItem to="/collections" icon={<CheckCircle size={22} />} label="Success" active={location.pathname === '/collections'} />
        <NavItem to="/failed" icon={<XCircle size={22} />} label="Failed" active={location.pathname === '/failed'} />
        <NavItem to="/audit" icon={<FileText size={22} />} label="Audit" active={location.pathname === '/audit'} />
      </footer>
    </div>
  );
}

function NavItem({ to, icon, label, active }) {
  return (
    <Link to={to} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textDecoration: 'none', color: active ? 'var(--brand-red)' : 'var(--text-muted)', fontSize: '12px', fontWeight: active ? 'bold' : 'normal' }}>
      {icon}
      <span style={{ marginTop: '4px' }}>{label}</span>
    </Link>
  );
}