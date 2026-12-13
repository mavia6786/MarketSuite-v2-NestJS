// Where a user must go instead of this dashboard (or null to stay).
// The API enforces all of this too; this only stops wrong pages from flashing up.
export function dashboardRedirect({ isAuthenticated, hasShop, currentShop, currentUser }, expectedType) {
  if (!isAuthenticated) return '/login';
  if (currentUser?.mustChangePassword) return '/change-password';
  if (!hasShop) return '/register-shop';
  if (currentShop?.type && currentShop.type !== expectedType) return currentShop.type === 'Clothes' ? '/dashboard/clothes' : '/dashboard';
  return null;
}
