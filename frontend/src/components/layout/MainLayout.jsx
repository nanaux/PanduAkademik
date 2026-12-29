import React from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import './MainLayout.css';

const MainLayout = () => {
  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-scrollable-area">
        <main className="main-content-container">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default MainLayout;
