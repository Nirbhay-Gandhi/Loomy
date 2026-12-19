import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { LoaderCircle, type LucideIcon } from 'lucide-react';
import { cn } from '../utils/cn';

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  icon: LucideIcon;
  tooltip?: string;
  showLabel?: boolean;
  pressed?: boolean;
  busy?: boolean;
  tooltipAlign?: 'center' | 'left' | 'right';
}

/**
 * Shared toolbar button: always has an accessible name and a hover/focus
 * tooltip, plus optional visible label and toggle state.
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      label,
      icon: Icon,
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
        data-tooltip={tip}
        title={tip}
        disabled={disabled || busy}
      >
        {busy ? (
          <LoaderCircle className="icon-btn__icon spin" aria-hidden="true" />
        ) : (
          <Icon className="icon-btn__icon" aria-hidden="true" />
        )}
        {showLabel && <span className="icon-btn__label">{label}</span>}
      </button>
    );
  },
);
