import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { SIDEBAR_MAX, SIDEBAR_MIN, useUiStore } from "../../stores/uiStore";

/* The stretchable sidebar (prototype v0.4): drag the right edge to resize,
 * clamped between SIDEBAR_MIN (tree still readable) and SIDEBAR_MAX.
 * Width lives in uiStore so it survives route changes. */

export function ResizableSidebar({ children }: { children: ReactNode }) {
  const width = useUiStore((s) => s.sidebarWidth);
  const setWidth = useUiStore((s) => s.setSidebarWidth);
  const dragging = useRef(false);

  const onMove = useCallback(
    (e: MouseEvent) => {
      if (!dragging.current) return;
      setWidth(e.clientX);
    },
    [setWidth],
  );

  const onUp = useCallback(() => {
    dragging.current = false;
    document.body.style.cursor = "";
  }, []);

  useEffect(() => {
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, [onMove, onUp]);

  return (
    <aside
      className="relative shrink-0 border-r border-slate-200 bg-white"
      style={{ width }}
    >
      <div className="h-full overflow-y-auto">{children}</div>
      {/* drag handle */}
      <div
        className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize hover:bg-blue-400/50"
        onMouseDown={() => {
          dragging.current = true;
          document.body.style.cursor = "col-resize";
        }}
        title={`Drag to resize (${SIDEBAR_MIN}–${SIDEBAR_MAX}px)`}
      />
    </aside>
  );
}
