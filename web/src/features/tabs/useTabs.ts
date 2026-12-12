import { useUiStore } from "../../stores/uiStore";

/* Thin wrappers around uiStore so components read tab state through a
 * feature-owned hook instead of importing the raw store everywhere. */

export function useTabs() {
  const tabs = useUiStore((s) => s.tabs);
  const activePageId = useUiStore((s) => s.activePageId);
  const activateTab = useUiStore((s) => s.activateTab);
  const closeTab = useUiStore((s) => s.closeTab);
  return { tabs, activePageId, activateTab, closeTab };
}
