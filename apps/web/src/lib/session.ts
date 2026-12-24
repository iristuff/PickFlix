import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Me } from "@pickflix/shared";
import { api, ApiError } from "./api";

export const meKey = ["me"] as const;
const emailSignInKey = ["me", "emailSignIn"] as const;

/** Current user, or null when signed out (401). */
export function useMe() {
  const qc = useQueryClient();
  return useQuery<Me | null>({
    queryKey: meKey,
    queryFn: async () => {
      try {
        const res = await api.me();
        qc.setQueryData(emailSignInKey, res.emailSignIn);
        return res.user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: 60_000,
    retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 6,
    retryDelay: (n) => Math.min(8000, 1000 * 2 ** n),
  });
}

/**
 * Whether this server can send magic links. False on the free deploy (no mailer), so the
 * email upgrade stays hidden instead of promising an email that never arrives.
 */
export function useEmailSignIn(): boolean {
  const q = useQuery<boolean>({
    queryKey: emailSignInKey,
    queryFn: async () => (await api.me()).emailSignIn,
    staleTime: Infinity,
    retry: false,
  });
  return q.data ?? false;
}

export function useGuestSignIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.guest({ name }),
    onSuccess: (res) => {
      qc.setQueryData(meKey, res.user);
      qc.setQueryData(emailSignInKey, res.emailSignIn);
    },
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.updateMe,
    onSuccess: (res) => {
      qc.setQueryData(meKey, res.user);
      qc.setQueryData(emailSignInKey, res.emailSignIn);
    },
  });
}
