import { NotebookPen } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";

/* Shown at /w/:wsId when no page is open (fresh workspace entry or the
 * last tab was closed). The workspace itself has no "content" — a page
 * is always the thing you look at. */

export function NoPageOpen() {
  return (
    <EmptyState
      icon={<NotebookPen size={40} />}
      title="No page open"
      hint="Pick a page from the tree, or use Create to add a page or an app under the active parent."
    />
  );
}
