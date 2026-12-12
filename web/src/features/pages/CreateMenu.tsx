import { useNavigate } from "react-router-dom";
import { Code2, FileText, Plus } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Dropdown, DropdownItem } from "../../components/ui/Dropdown";
import { useUiStore } from "../../stores/uiStore";
import { useCreatePage } from "./queries";
import type { PageType } from "../../types";

/* The Create menu from prototype v0.4: a dropdown with "Add page" and
 * "Add app". New pages are created under the ACTIVE page (or at the root
 * if none), then opened in edit mode — exactly the prototype behaviour. */

export function CreateMenu({ wsId }: { wsId: string }) {
  const navigate = useNavigate();
  const create = useCreatePage(wsId);
  const activePageId = useUiStore((s) => s.activePageId);
  const openTab = useUiStore((s) => s.openTab);
  const expand = useUiStore((s) => s.expand);

  const add = (type: PageType) => {
    const parentId = activePageId; // under the active page; root if none open
    create.mutate(
      {
        parent_id: parentId,
        title: type === "note" ? "Untitled page" : "Untitled app",
        page_type: type,
      },
      {
        onSuccess: (page) => {
          if (parentId) expand(parentId); // reveal the new child in the tree
          openTab(page);
          navigate(`/w/${wsId}/p/${page.id}`);
        },
      },
    );
  };

  return (
    <Dropdown
      trigger={
        <Button variant="primary" className="!px-2 !py-1 text-xs">
          <Plus size={14} /> Create
        </Button>
      }
    >
      <DropdownItem onClick={() => add("note")}>
        <FileText size={14} className="text-slate-400" /> Add page
        <span className="ml-auto text-[10px] text-slate-400">note</span>
      </DropdownItem>
      <DropdownItem onClick={() => add("embed")}>
        <Code2 size={14} className="text-violet-500" /> Add app
        <span className="ml-auto text-[10px] text-slate-400">embed</span>
      </DropdownItem>
    </Dropdown>
  );
}
