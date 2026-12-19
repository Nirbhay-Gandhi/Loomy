import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { PageContent } from "../../types";

/* Feature hooks for note bodies. The content query is never invalidated
 * after save — the editor owns the text between keystrokes; the server
 * copy is only the initial value and the saved echo. */

export function usePageContent(pageId: string) {
  return useQuery<PageContent>({
    queryKey: ["content", pageId],
    queryFn: () => api.getPageContent(pageId),
  });
}

export function useSaveContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ pageId, mdContent }: { pageId: string; mdContent: string }) =>
      api.savePageContent(pageId, mdContent),
    onSuccess: (content) =>
      qc.setQueryData(["content", content.page_id], content),
  });
}
