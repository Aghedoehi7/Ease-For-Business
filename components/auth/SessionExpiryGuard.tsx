'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';

const protectedRoutes = [
  '/admin',
  '/dashboard',
  '/expenses',
  '/inventory',
  '/profile',
  '/reports',
  '/sell',
  '/settings',
];

export default function SessionExpiryGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const cachedUser = useAuthStore((state) => state.user);

  useEffect(() => {
    const shouldCheckSession =
      !!pathname &&
      (Boolean(cachedUser) ||
        protectedRoutes.some(
          (route) => pathname === route || pathname.startsWith(`${route}/`)
        ));

    if (!shouldCheckSession) return;

    let active = true;
    let checking = false;
    let redirecting = false;
    const controller = new AbortController();

    const checkSession = async () => {
      if (checking || redirecting) return;
      checking = true;

      try {
        const response = await fetch('/api/auth/session', {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });

        if (!active) return;

        if (response.status === 401) {
          redirecting = true;
          const authStore = useAuthStore.getState();
          authStore.setUser(null);
          authStore.setSessionToken(null);
          router.replace('/auth/signin');
        } else if (!response.ok) {
          console.error(`Session check failed with status ${response.status}`);
        }
      } catch (error) {
        if (
          active &&
          !(error instanceof DOMException && error.name === 'AbortError')
        ) {
          console.error('Unable to verify the current session:', error);
        }
      } finally {
        checking = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkSession();
      }
    };

    void checkSession();
    const intervalId = window.setInterval(() => {
      void checkSession();
    }, 30_000);
    window.addEventListener('focus', checkSession);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkSession);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [cachedUser, pathname, router]);

  return null;
}
