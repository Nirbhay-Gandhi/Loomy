import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../utils/cn';

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  icon: string; // Material Symbols Rounded icon name
  tooltip?: string;
  showLabel?: boolean;
  pressed?: boolean;
  busy?: boolean;
  tooltipAlign?: 'center' | 'left' | 'right';
}

/**
 * Shared toolbar button: always has an accessible name and a hover/focus
 * tooltip, plus optional visible label and toggle state.
 * Uses Material Symbols Rounded (msr) icons for Loomy consistency.
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      label,
      icon,
      tooltip,
      showLabel = false,
      pressed,
      busy = false,
      tooltipAlign = 'center',
      className,
      type = 'button',
      disabled,
      ...rest
    },
    ref,
  ) {
    const tip = tooltip ?? label;
    return (
      <button
        {...rest}
        ref={ref}
        type={type}
        className={cn(
          'icon-btn',
          showLabel && 'icon-btn--label',
          pressed && 'is-active',
          `icon-btn--tip-${tooltipAlign}`,
          className,
        )}
        aria-label={label}
        aria-pressed={pressed}
        aria-busy={busy || undefined}
        data-tip={tip}
        title={tip}
        disabled={disabled || busy}
      >
        {busy ? (
          <span className="msr spin" aria-hidden="true">progress_activity</span>
        ) : (
          <span className="msr" aria-hidden="true">{icon}</span>
        )}
        {showLabel && <span className="icon-btn__label">{label}</span>}
      </button>
    );
  },
);