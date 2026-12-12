import type { ReactNode } from "react";

/* Reusable primitive #4: EmptyState — every "nothing here yet" screen. */

interface Props {
  icon: ReactNode;
  title: string;
  hint: string;
}

export function EmptyState({ icon, title, hint }: Props) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
      <div className="text-slate-300">{icon}</div>
      <p className="text-sm font-medium text-slate-600">{title}</p>
      <p className="max-w-sm text-xs text-slate-400">{hint}</p>
    </div>
  );
}
