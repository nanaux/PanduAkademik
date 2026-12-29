import React from 'react';
import { Outlet } from 'react-router-dom';
import AdminSidebar from './AdminSidebar';
import AdminHeader from './AdminHeader';
import './AdminLayout.css';

const AdminLayout = () => {
  return (
    <div className="admin-app-layout">
      <AdminSidebar />
      <div className="admin-main-scrollable-area">
        <AdminHeader />
        <main className="admin-main-content-container">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
