import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import styles from './Sidebar.module.css';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: '📊' },
  { to: '/campaigns', label: 'Campaigns', icon: '🎯' },
  { to: '/ads/pending', label: 'Pending Approval', icon: '⏳' },
  { to: '/ads/deployed', label: 'Deployed Ads', icon: '🚀' },
  { to: '/settings/api-keys', label: 'API Keys', icon: '🔑' },
  { to: '/settings/guardrails', label: 'Guardrails', icon: '🛡️' },
  { to: '/billing', label: 'Billing', icon: '💳' },
];

const adminItems = [
  { to: '/admin/packages', label: 'Packages', icon: '📦' },
  { to: '/admin/users', label: 'Users', icon: '👥' },
  { to: '/admin/revenue', label: 'Revenue', icon: '💰' },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <aside className={styles.sidebar}>
      <div className={styles.logo}>
        <span>Agent Ad Buy</span>
      </div>

      <nav className={styles.nav}>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `${styles.navItem} ${isActive ? styles.active : ''}`}
          >
            <span className={styles.icon}>{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}

        {user?.is_admin && (
          <>
            <div className={styles.sectionLabel}>Admin</div>
            {adminItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `${styles.navItem} ${isActive ? styles.active : ''}`}
              >
                <span className={styles.icon}>{item.icon}</span>
                <span>{item.label}</span>
              </NavLink>
            ))}
          </>
        )}
      </nav>

      <div className={styles.userSection}>
        <div className={styles.userInfo}>
          <div className={styles.userEmail}>{user?.email}</div>
          <div className={styles.userTier}>{user?.subscription_tier} plan</div>
        </div>
        <button onClick={handleLogout} className={styles.logoutBtn}>Sign Out</button>
      </div>
    </aside>
  );
}
