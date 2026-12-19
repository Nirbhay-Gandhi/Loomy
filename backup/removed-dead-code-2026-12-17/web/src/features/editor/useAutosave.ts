import { useEffect, useRef, useState } from "react";
import { useSaveContent } from "./queries";

export type SaveStatus = "saved" | "dirty" | "saving";

/* Autosave, the classic debounce pattern:
 * every keystroke resets a 1.2s timer; only when typing PAUSES does the
 * save mutation fire. `ready` guards the first render (loading the
 * content from the server is not an "edit"). Power loss costs at most
 * 1.2 seconds of typing. */

const DEBOUNCE_MS = 1200;

export function useAutosave(pageId: string, text: string, ready: boolean): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const save = useSaveContent();
  const skipFirst = useRef(true);

  useEffect(() => {
    if (!ready) return;
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    setStatus("dirty");
    const timer = setTimeout(() => {
      setStatus("saving");
      save.mutate({ pageId, mdContent: text }, { onSuccess: () => setStatus("saved") });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, ready]);

  return status;
}
