import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { MicroApp } from "../../types";

/* Which registered micro-app does this embed page run? GET /pages/{id}/embed */

export function useEmbed(pageId: string) {
  return useQuery<MicroApp | null>({
    queryKey: ["embed", pageId],
    queryFn: () => api.getEmbed(pageId),
  });
}
