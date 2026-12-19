import {
  Check,
  Eraser,
  Highlighter,
  MousePointer2,
  Pen,
  Redo2,
  Type,
  Undo2,
} from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_SIZES,
  INK_COLORS,
  INK_SIZES,
  TEXT_SIZES,
} from '../annotations/constants';
import type { AnnotationTool } from '../types';
import { MOD_LABEL } from '../utils/dom';
import { IconButton } from './IconButton';

interface AnnotationToolbarProps {
  tool: AnnotationTool;
  styleKind: 'ink' | 'highlight' | 'text';
  color: string;
  size: number;
  styleDisabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isSaving: boolean;
  onToolChange: (tool: AnnotationTool) => void;
  onColorChange: (color: string) => void;
  onSizeChange: (size: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onDone: () => void;
}

const TOOLS: Array<{
  id: AnnotationTool;
  label: string;
  icon: typeof MousePointer2;
  tooltip: string;
}> = [
  {
    id: 'select',
    label: 'Select',
    icon: MousePointer2,
    tooltip: 'Select and move annotations',
  },
  { id: 'ink', label: 'Pen', icon: Pen, tooltip: 'Draw a freehand pen stroke' },
  {
    id: 'highlight',
    label: 'Highlight',
    icon: Highlighter,
    tooltip: 'Draw a translucent highlight over the page',
  },
  { id: 'text', label: 'Text', icon: Type, tooltip: 'Add a multiline text annotation' },
  {
    id: 'eraser',
    label: 'Eraser',
    icon: Eraser,
    tooltip: 'Erase added annotations (never the PDF)',
  },
];

export function AnnotationToolbar({
  tool,
  styleKind,
  color,
  size,
  styleDisabled,
  canUndo,
  canRedo,
  isSaving,
  onToolChange,
  onColorChange,
  onSizeChange,
  onUndo,
  onRedo,
  onDone,
}: AnnotationToolbarProps) {
  const colors = styleKind === 'highlight' ? HIGHLIGHT_COLORS : INK_COLORS;
  const sizes =
    styleKind === 'highlight' ? HIGHLIGHT_SIZES : styleKind === 'text' ? TEXT_SIZES : INK_SIZES;
  const kindLabel =
    styleKind === 'highlight' ? 'Highlighter' : styleKind === 'text' ? 'Text' : 'Pen';
  const sizeLabel = styleKind === 'text' ? 'Font size' : 'Stroke thickness';

  return (
    <div className="annotation-toolbar" role="toolbar" aria-label="Annotation tools">
      <div className="annotation-group" role="group" aria-label="Annotation tool">
        {TOOLS.map((item) => (
          <IconButton
            key={item.id}
            icon={item.icon}
            label={item.label}
            tooltip={item.tooltip}
            pressed={tool === item.id}
            onClick={() => onToolChange(item.id)}
            data-testid={`tool-${item.id}`}
          />
        ))}
      </div>

      {tool !== 'eraser' && (
        <>
          <div className="annotation-group" role="group" aria-label={`${kindLabel} color`}>
            <div className="swatch-row">
              {colors.map((choice) => (
                <button
                  key={choice.value}
                  type="button"
                  className={`color-swatch${color === choice.value ? ' is-active' : ''}`}
                  style={{ '--swatch-color': choice.value } as React.CSSProperties}
                  aria-label={`${kindLabel} color: ${choice.name}`}
                  aria-pressed={color === choice.value}
                  title={`${kindLabel} color: ${choice.name}`}
                  disabled={styleDisabled}
                  onClick={() => onColorChange(choice.value)}
                  data-testid={`color-${choice.value.slice(1)}`}
                />
              ))}
            </div>
          </div>

          <div className="annotation-group" role="group" aria-label={sizeLabel}>
            <div className="size-row">
              {sizes.map((choice) => (
                <button
                  key={choice.value}
                  type="button"
                  className={`size-option${size === choice.value ? ' is-active' : ''}`}
                  aria-label={`${sizeLabel}: ${choice.name} (${choice.value} pt)`}
                  aria-pressed={size === choice.value}
                  title={`${sizeLabel}: ${choice.name} (${choice.value} pt)`}
                  disabled={styleDisabled}
                  onClick={() => onSizeChange(choice.value)}
                  data-testid={`size-${choice.value}`}
                  data-size-kind={styleKind}
                >
                  {styleKind === 'text' ? (
                    <span className="size-option__text">{choice.value}</span>
                  ) : styleKind === 'highlight' ? (
                    <span
                      className="size-option__bar"
                      style={{ height: `${Math.max(3, Math.min(8, Math.round(choice.value / 5)))}px` }}
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className="size-option__dot"
                      style={{ width: `${Math.max(4, Math.min(13, choice.value + 2))}px`, height: `${Math.max(4, Math.min(13, choice.value + 2))}px` }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="toolbar-spacer" />

      <div className="annotation-group annotation-group--history" role="group" aria-label="History">
        <IconButton
          icon={Undo2}
          label="Undo"
          tooltip={`Undo (${MOD_LABEL}+Z)`}
          disabled={!canUndo}
          onClick={onUndo}
          data-testid="undo"
        />
        <IconButton
          icon={Redo2}
          label="Redo"
          tooltip={`Redo (${MOD_LABEL}+Y or ${MOD_LABEL}+Shift+Z)`}
          disabled={!canRedo}
          onClick={onRedo}
          data-testid="redo"
        />
      </div>

      <button
        type="button"
        className="done-button"
        onClick={onDone}
        disabled={isSaving}
        aria-label={isSaving ? 'Saving annotations…' : 'Save and finish annotating'}
        aria-busy={isSaving || undefined}
        title={isSaving ? 'Saving annotations…' : 'Save annotations and finish'}
        data-testid="done-annotating"
      >
        <Check size={16} strokeWidth={2.4} aria-hidden="true" />
        <span>{isSaving ? 'Saving…' : 'Done'}</span>
      </button>
    </div>
  );
}
