import React from 'react';
import NotificationBell from '../notifications/NotificationBell';
import './TopHeader.css';

const TopHeader = ({ title, action }) => {
  return (
    <header className="global-top-header">
      <div className="header-left">
        <h1 className="header-page-title">{title}</h1>
      </div>
      <div className="header-right">
        {action}
        <NotificationBell />
      </div>
    </header>
  );
};

export default TopHeader;
