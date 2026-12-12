/* ============================================================
   queryClient.ts — the app-wide TanStack Query cache.
   Created exactly once here: main.tsx feeds it to React via
   QueryClientProvider, and non-component code (features/pages/
   queries.ts discardPageIfEmpty) can import the same instance to
   invalidate after imperative mutations.
   ============================================================ */
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient();
