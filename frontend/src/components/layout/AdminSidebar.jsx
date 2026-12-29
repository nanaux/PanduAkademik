import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Library, 
  ScanText, 
  CheckSquare, 
  BarChart4, 
  HelpCircle, 
  Settings,
  LogOut
} from 'lucide-react';
import './AdminSidebar.css';

const AdminSidebar = () => {
  const menuItems = [
    { path: '/admin/dashboard', name: 'Dashboard', icon: <LayoutDashboard size={20} /> },
    { path: '/admin/registri', name: 'Registri Dokumen', icon: <Library size={20} /> },
    { path: '/admin/ocr', name: 'OCR Dokumen', icon: <ScanText size={20} /> },
    { path: '/admin/validasi', name: 'Validasi Dokumen', icon: <CheckSquare size={20} /> },
    { path: '/admin/evaluasi', name: 'Evaluasi Sistem', icon: <BarChart4 size={20} /> },
    { path: '/admin/faq', name: 'FAQ', icon: <HelpCircle size={20} /> },
    { path: '/admin/pengaturan', name: 'Pengaturan', icon: <Settings size={20} /> },
  ];

  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar-header">
        <div className="admin-sidebar-title" style={{ color: 'white' }}>ADMIN JANGKAR</div>
      </div>
      
      <nav className="admin-sidebar-nav">
        {menuItems.map((item) => (
          <NavLink 
            key={item.path} 
            to={item.path} 
            className={({ isActive }) => `admin-sidebar-item ${isActive ? 'active' : ''}`}
          >
            {item.icon}
            <span>{item.name}</span>
          </NavLink>
        ))}
      </nav>

      <div className="admin-sidebar-footer">
        <NavLink to="/login" className="admin-sidebar-item">
          <LogOut size={20} />
          <span>Keluar</span>
        </NavLink>
      </div>
    </aside>
  );
};

export default AdminSidebar;
