import { Navigate, Outlet } from 'react-router';
import { useMe } from '../api/hooks';
import { Spinner } from './ui';

/** Shows the app to signed-in users and sends everyone else to /login. */
export function RequireAuth() {
  const { data, isLoading } = useMe();
  if (isLoading) return <Spinner />;
  if (!data) return <Navigate to="/login" replace />;
  return <Outlet />;
}

/** Keeps signed-in users away from the sign-in pages. */
export function GuestOnly() {
  const { data, isLoading } = useMe();
  if (isLoading) return <Spinner />;
  if (data) return <Navigate to="/" replace />;
  return <Outlet />;
}
