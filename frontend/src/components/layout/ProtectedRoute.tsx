// Auth guard is now handled by the _authenticated layout route's beforeLoad.
// This wrapper is kept for backwards compatibility with any remaining imports.

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  return <>{children}</>;
}
