import { createBrowserRouter } from "react-router-dom";
import { WorkspaceGrid } from "../features/workspaces/WorkspaceGrid";
import { WorkspaceLayout } from "./layouts/WorkspaceLayout";
import { NoPageOpen } from "./layouts/NoPageOpen";
import { PageView } from "../features/pages/PageView";

/* Routes mirror the design doc (Section 4.3):
 *   /                      the Workspace tab — card grid
 *   /w/:wsId               a workspace — sidebar + tabs + content
 *   /w/:wsId/p/:pageId     a specific open page (note or embed)
 * ToDo and Calendar tabs arrive in M5 as new top-level routes.
 */
export const router = createBrowserRouter([
  { path: "/", element: <WorkspaceGrid /> },
  {
    path: "/w/:wsId",
    element: <WorkspaceLayout />,
    children: [
      { index: true, element: <NoPageOpen /> },
      { path: "p/:pageId", element: <PageView /> },
    ],
  },
]);
