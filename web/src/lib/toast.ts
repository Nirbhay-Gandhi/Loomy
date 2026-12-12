/* ============================================================
   toast.ts — the little notification popup, prototype style.
   Any component can call toast('Saved!') — the <Toasts/> component
   in App listens for these events and renders the stack.
   (Kept tiny on purpose; a notification library is overkill.)
   ============================================================ */
export function toast(msg: string, icon = 'info'): void {
  window.dispatchEvent(new CustomEvent('loomy:toast', { detail: { msg, icon } }));
}
