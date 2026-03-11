import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/Auth/ProtectedRoute';
import Sidebar from './components/Shared/Sidebar';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import CampaignsPage from './pages/CampaignsPage';
import PendingAdsPage from './pages/PendingAdsPage';
import DeployedAdsPage from './pages/DeployedAdsPage';
import APIKeysPage from './pages/APIKeysPage';
import BillingPage from './pages/BillingPage';
import AdminPackagesPage from './pages/AdminPackagesPage';
import AdminUsersPage from './pages/AdminUsersPage';
import AdminRevenuePage from './pages/AdminRevenuePage';

function AppLayout() {
  return (
    <div style={{ display: 'flex' }}>
      <Sidebar />
      <main style={{ marginLeft: '240px', flex: 1, minHeight: '100vh', background: '#f8f9fa' }}>
        <Outlet />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Protected app routes */}
          <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/campaigns" element={<CampaignsPage />} />
            <Route path="/ads/pending" element={<PendingAdsPage />} />
            <Route path="/ads/deployed" element={<DeployedAdsPage />} />
            <Route path="/settings/api-keys" element={<APIKeysPage />} />
            <Route path="/billing" element={<BillingPage />} />

            {/* Admin routes */}
            <Route path="/admin/packages" element={
              <ProtectedRoute adminOnly><AdminPackagesPage /></ProtectedRoute>
            } />
            <Route path="/admin/users" element={
              <ProtectedRoute adminOnly><AdminUsersPage /></ProtectedRoute>
            } />
            <Route path="/admin/revenue" element={
              <ProtectedRoute adminOnly><AdminRevenuePage /></ProtectedRoute>
            } />
          </Route>

          {/* Default redirect */}
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
