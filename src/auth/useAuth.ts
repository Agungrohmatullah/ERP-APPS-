import { useContext } from 'react';
import { AuthContextValue, GoogleAuthContext } from './GoogleAuthProvider';

export function useAuth(): AuthContextValue {
  const ctx = useContext(GoogleAuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside GoogleAuthProvider');
  }
  return ctx;
}
