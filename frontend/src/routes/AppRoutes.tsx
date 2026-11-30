import { Navigate, Route, Routes } from 'react-router-dom';
import { UserRole } from '../api/types';
import { AdminDashboard } from '../features/admin/AdminDashboard';
import { useAuth } from '../features/auth/AuthContext';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { VerifyOtpPage } from '../features/auth/VerifyOtpPage';
import { StudentDashboard } from '../features/student/StudentDashboard';
import { StudentDetailPage } from '../features/students/StudentDetailPage';
import { SupervisorDashboard } from '../features/supervisor/SupervisorDashboard';
import { TeacherDashboard } from '../features/teacher/TeacherDashboard';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleGuard } from './RoleGuard';

const ROLE_HOME: Record<UserRole, string> = {
  SuperAdmin: '/admin',
  Supervisor: '/supervisor',
  Teacher: '/teacher',
  Student: '/student'
};

function HomeRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-light-bg dark:bg-dark-bg flex items-center justify-center text-sm font-bold">
        جارٍ التحميل...
      </div>
    );
  }
  return <Navigate to={user ? ROLE_HOME[user.role] : '/login'} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-otp" element={<VerifyOtpPage />} />

      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['SuperAdmin']}>
              <AdminDashboard />
            </RoleGuard>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/students/:studentId"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['SuperAdmin']}>
              <StudentDetailPage />
            </RoleGuard>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/students/:studentId/reports"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['SuperAdmin']}>
              <StudentDetailPage initialSection="reports" />
            </RoleGuard>
          </ProtectedRoute>
        }
      />

      <Route
        path="/supervisor"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['Supervisor']}>
              <SupervisorDashboard />
            </RoleGuard>
          </ProtectedRoute>
        }
      />
      <Route
        path="/supervisor/students/:studentId"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['Supervisor']}>
              <StudentDetailPage />
            </RoleGuard>
          </ProtectedRoute>
        }
      />
      <Route
        path="/supervisor/students/:studentId/reports"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['Supervisor']}>
              <StudentDetailPage initialSection="reports" />
            </RoleGuard>
          </ProtectedRoute>
        }
      />

      <Route
        path="/teacher"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['Teacher']}>
              <TeacherDashboard />
            </RoleGuard>
          </ProtectedRoute>
        }
      />
      <Route
        path="/teacher/students/:studentId"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['Teacher']}>
              <StudentDetailPage />
            </RoleGuard>
          </ProtectedRoute>
        }
      />
      <Route
        path="/teacher/students/:studentId/reports"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['Teacher']}>
              <StudentDetailPage initialSection="reports" />
            </RoleGuard>
          </ProtectedRoute>
        }
      />

      <Route
        path="/student"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['Student']}>
              <StudentDashboard />
            </RoleGuard>
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
