import type { ButtonHTMLAttributes } from "react";

/* Reusable primitive #1: Button. Everything clickable that isn't a link or
 * a tab uses this — one place to restyle all buttons in the app. */

type Variant = "primary" | "ghost" | "danger";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const styles: Record<Variant, string> = {
  primary:
    "bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 disabled:bg-blue-300",
  ghost:
    "bg-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900",
  danger:
    "bg-transparent text-red-600 hover:bg-red-50",
};

export function Button({ variant = "ghost", className = "", ...rest }: Props) {
  return (
    <button
      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-sm font-medium
                  transition-colors disabled:cursor-not-allowed disabled:opacity-60
                  ${styles[variant]} ${className}`}
      {...rest}
    />
  );
}
