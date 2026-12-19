import { UserRound } from "lucide-react";

/* Stub for M1: Google sign-in via Supabase Auth replaces this button.
 * The API contract it will use (GET /api/v1/auth/me) is already mocked. */

export function SignInButton() {
  return (
    <button
      title="Google sign-in ships in M1 (Supabase Auth)"
      className="flex items-center gap-1.5 rounded px-2 py-1.5 text-sm text-slate-500
                 hover:bg-slate-100 hover:text-slate-700"
    >
      <UserRound size={16} />
      Sign in
    </button>
  );
}
