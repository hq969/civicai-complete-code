import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import { RegisterPage } from './pages/RegisterPage';
import { LoginPage } from './pages/LoginPage';
import { CitizenDashboardPage } from './pages/CitizenDashboardPage';
import { SubmitComplaintPage } from './pages/SubmitComplaintPage';
import { MyComplaintsPage } from './pages/MyComplaintsPage';
import { ComplaintDetailPage } from './pages/ComplaintDetailPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { CitizenProfilePage } from './pages/CitizenProfilePage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ComplaintManagementPage } from './pages/ComplaintManagementPage';
import { DepartmentManagementPage } from './pages/DepartmentManagementPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { OfficerDashboardPage } from './pages/OfficerDashboardPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/login" element={<LoginPage />} />

      {/* Citizen routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <CitizenDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/submit-complaint"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <SubmitComplaintPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-complaints"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <MyComplaintsPage />
          </ProtectedRoute>
        }
      />

      {/* Shared authenticated routes */}
      <Route
        path="/complaints/:id"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
            <ComplaintDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
            <NotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
            <CitizenProfilePage />
          </ProtectedRoute>
        }
      />

      {/* Admin routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/complaints"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <ComplaintManagementPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/departments"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DepartmentManagementPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/analytics"
        element={
          <ProtectedRoute allowedRoles={['ADMIN', 'OFFICER']}>
            <AnalyticsPage />
          </ProtectedRoute>
        }
      />

      {/* Officer route */}
      <Route
        path="/officer"
        element={
          <ProtectedRoute allowedRoles={['OFFICER']}>
            <OfficerDashboardPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
