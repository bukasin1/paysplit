'use client';

import type { Route } from 'next';
import { routes } from '@/lib/routes';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api, ApiError } from './api';
import type { Me } from './types';

/** The signed-in user, or null when signed out. */
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api<Me>('/auth/me');
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });
}

export const isAdmin = (me: Me | null | undefined) => !!me?.roles.includes('admin');

/** The next setup step a customer still has to finish, or the dashboard. */
export function customerHome(me: Me): Route {
  if (!me.emailVerified) return routes.verifyEmail;
  if (!me.onboarded) return routes.onboarding;
  if (me.kycStatus !== 'approved') return routes.verifyIdentity;
  return routes.dashboard;
}

export function useSignOut() {
  const client = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => api('/auth/sign-out', { method: 'POST' }),
    onSettled: () => {
      const wasAdmin = isAdmin(client.getQueryData<Me | null>(['me']));
      client.clear();
      router.replace(wasAdmin ? routes.admin.login : routes.login);
    },
  });
}
