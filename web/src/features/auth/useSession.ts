import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { User } from "../../types";

/* The session hook. Today it just reads the mocked /auth/me endpoint so
 * every screen can assume "someone is signed in". In M1 this becomes the
 * Supabase session: supabase-js returns the same User shape, and this
 * hook is the ONLY file that changes. */

export function useSession() {
  return useQuery<User>({
    queryKey: ["me"],
    queryFn: () => api.getMe(),
    staleTime: Infinity,
  });
}
