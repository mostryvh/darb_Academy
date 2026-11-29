import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { UserRole } from '../api/types';
import { useAuth } from '../features/auth/AuthContext';

const ROLE_HOME: Record<UserRole, string> = {
  SuperAdmin: '/admin',
  Supervisor: '/supervisor',
  Teacher: '/teacher',
  Student: '/student'
};

export function RoleGuard({
  allowedRoles,
  children
}: {
  allowedRoles: readonly UserRole[];
  children: ReactNode;
}) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role]} replace />;
  }

  return <>{children}</>;
}
