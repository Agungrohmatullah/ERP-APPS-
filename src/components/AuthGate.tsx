import React from 'react';
import { useAuth } from '../auth/useAuth';
import { AuthPage } from './AuthPage';

export const AuthGate: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, token } = useAuth();

  if (!user || !token) {
    return <AuthPage />;
  }

  return <>{children}</>;
};
