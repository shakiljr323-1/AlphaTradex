/**
 * Centralized Super Admin & legacy route helpers.
 * - Legacy `/admin` (case-insensitive) is completely disabled and redirected to `/`.
 * - Super Admin Panel is exclusively accessible via `/shakil` (case-insensitive).
 */

export function isLegacyAdminUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hash = window.location.hash.replace(/\/+$/, '').toLowerCase();
  return (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    path.endsWith('/admin') ||
    hash === '#/admin' ||
    hash.startsWith('#/admin/')
  );
}

export function isSuperAdminRouteUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hash = window.location.hash.replace(/\/+$/, '').toLowerCase();
  return path === '/shakil' || path.endsWith('/shakil') || hash === '#/shakil';
}

export function stripLegacyAdminUrl(): void {
  if (typeof window === 'undefined') return;
  if (isLegacyAdminUrl()) {
    window.history.replaceState({}, '', '/');
  }
}

export function exitSuperAdminRouteUrl(): void {
  if (typeof window === 'undefined') return;
  const cleanHash = window.location.hash.replace(/\/+$/, '').toLowerCase();
  if (cleanHash === '#/shakil') {
    window.location.hash = '';
  }
  const cleanPath = window.location.pathname.replace(/\/+$/, '');
  if (/\/shakil$/i.test(cleanPath)) {
    const nextPath = cleanPath.replace(/\/shakil$/i, '') || '/';
    window.history.replaceState({}, '', nextPath.endsWith('/') ? nextPath : `${nextPath}/`);
  }
}

export function openSuperAdminRouteUrl(): void {
  if (typeof window === 'undefined') return;
  window.history.pushState({}, '', '/shakil');
  window.dispatchEvent(new PopStateEvent('popstate'));
}
