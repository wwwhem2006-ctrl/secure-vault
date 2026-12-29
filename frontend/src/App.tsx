import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { DashboardOverviewPage } from './pages/DashboardOverviewPage';
import { FilesPage } from './pages/FilesPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { PublicSharePage } from './pages/PublicSharePage';
import { RegisterPage } from './pages/RegisterPage';
import { SecurityCenterPage } from './pages/SecurityCenterPage';
import { SettingsPage } from './pages/SettingsPage';
import { SharedByMePage } from './pages/SharedByMePage';
import { SharedWithMePage } from './pages/SharedWithMePage';

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/share/:token" element={<PublicSharePage />} />

              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<DashboardOverviewPage />} />
                <Route path="files" element={<FilesPage mode="all" />} />
                <Route path="recent" element={<FilesPage mode="recent" />} />
                <Route path="starred" element={<FilesPage mode="starred" />} />
                <Route path="trash" element={<FilesPage mode="trash" />} />
                <Route path="shared-with-me" element={<SharedWithMePage />} />
                <Route path="shared-by-me" element={<SharedByMePage />} />
                <Route path="security" element={<SecurityCenterPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
