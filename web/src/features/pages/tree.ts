import type { Page, TreeNode } from "../../types";

/* Rebuilds nesting from the flat page list (the client twin of the
 * recursive CTE). Recursion in a nutshell: each root becomes a node, and
 * its children become the same function applied to its subtree. */

export function buildTree(pages: Page[]): TreeNode[] {
  const byParent = new Map<string | null, Page[]>();
  for (const p of pages) {
    byParent.set(p.parent_id, [...(byParent.get(p.parent_id) ?? []), p]);
  }
  const build = (parent: string | null): TreeNode[] =>
    (byParent.get(parent) ?? [])
      .sort((a, b) => a.position - b.position)
      .map((page) => ({ page, children: build(page.id) }));
  return build(null);
}

/** Flat lookup used by PageView to find the routed page inside the tree data. */
export function findPage(pages: Page[], pageId: string): Page | undefined {
  return pages.find((p) => p.id === pageId);
}
