import { useEffect, useRef, useState } from 'react';
import { cn } from '../utils/cn';

interface NumberFieldProps {
  value: string;
  onCommit: (raw: string) => void;
  ariaLabel: string;
  suffix?: string;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
  testId?: string;
}

/**
 * A small "commit on Enter/blur" input. While focused the user's draft is
 * preserved (so partial edits don't get overwritten); on blur the parent
 * validates/clamps it and the field re-syncs to the resulting value.
 */
export function NumberField({
  value,
  onCommit,
  ariaLabel,
  suffix,
  className,
  inputClassName,
  disabled,
  testId,
}: NumberFieldProps) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const cancelRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);

  const handleBlur = () => {
    setFocused(false);
    if (cancelRef.current) {
      cancelRef.current = false;
      setDraft(value);
      return;
    }
    onCommit(draft);
  };

  return (
    <span className={cn('commit-field', className)}>
      <input
        ref={inputRef}
        className={cn('commit-field__input', inputClassName)}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        aria-label={ariaLabel}
        data-testid={testId}
        value={draft}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => {
          setFocused(true);
          const input = event.currentTarget;
          requestAnimationFrame(() => {
            if (document.activeElement === input) input.select();
          });
        }}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            cancelRef.current = true;
            setDraft(value);
            event.currentTarget.blur();
          }
        }}
      />
      {suffix && (
        <span className="commit-field__suffix" aria-hidden="true">
          {suffix}
        </span>
      )}
    </span>
  );
}
