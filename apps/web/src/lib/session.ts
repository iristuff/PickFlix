import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Me } from "@pickflix/shared";
import { api, ApiError } from "./api";

export const meKey = ["me"] as const;

/** Current user, or null when signed out (401). */
export function useMe() {
  return useQuery<Me | null>({
    queryKey: meKey,
    queryFn: async () => {
      try {
        return (await api.me()).user;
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

export function useGuestSignIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.guest({ name }),
    onSuccess: (res) => qc.setQueryData(meKey, res.user),
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.updateMe,
    onSuccess: (res) => qc.setQueryData(meKey, res.user),
  });
}
