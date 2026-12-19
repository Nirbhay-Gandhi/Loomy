/* ============================================================
   subspaces.ts — additive subspace registry + page membership.

   A workspace's EXISTING pages need no migration: an unmapped page is
   implicitly in GENERAL. Explicit subspaces and new-page assignments
   live in a separate localStorage key per workspace, so mockApi.ts,
   mockData.ts and persist.ts remain untouched.
   ============================================================ */
import { useSyncExternalStore } from 'react';
import { normKid } from './mockData';
import type { TreeNode, WsColor } from '../types';

export const GENERAL_SUBSPACE_ID = 'general';

export interface Subspace {
  id: string;
  wsId: string;
  name: string;
  createdAt: string;
  /** Workspace-like card metadata (defaults keep older snapshots valid). */
  ic: string;
  c: WsColor;
  grp: string;
  desc: string;
  upd: string;
}

export interface SubspaceDetails {
  ic?: string;
  c?: WsColor;
  grp?: string;
  desc?: string;
}

interface SubspaceWorld {
  spaces: Subspace[];
  pageSpaces: Record<string, string>;
}

const worlds = new Map<string, SubspaceWorld>();
const listeners = new Set<() => void>();

function keyFor(wsId: string): string {
  return 'loomy-subspaces-v1:' + wsId;
}

function load(wsId: string): SubspaceWorld {
  const cached = worlds.get(wsId);
  if (cached) return cached;
  const world: SubspaceWorld = { spaces: [], pageSpaces: {} };
  try {
    const raw = localStorage.getItem(keyFor(wsId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SubspaceWorld>;
      if (Array.isArray(parsed.spaces)) {
        world.spaces = parsed.spaces.filter((s): s is Subspace =>
          !!s && typeof s.id === 'string' && typeof s.name === 'string' && s.id !== GENERAL_SUBSPACE_ID,
        ).map((s) => ({
          id: s.id,
          wsId,
          name: s.name,
          createdAt: String(s.createdAt || ''),
          ic: s.ic || 'space_dashboard',
          c: s.c || 'c-blue',
          grp: s.grp || 'Personal',
          desc: s.desc || '',
          upd: s.upd || 'recently',
        }));
      }
      if (parsed.pageSpaces && typeof parsed.pageSpaces === 'object' && !Array.isArray(parsed.pageSpaces)) {
        for (const [pageId, spaceId] of Object.entries(parsed.pageSpaces)) {
          if (typeof spaceId === 'string' && spaceId) world.pageSpaces[pageId] = spaceId;
        }
      }
    }
  } catch {
    /* malformed/unavailable storage → an empty additive world */
  }
  worlds.set(wsId, world);
  return world;
}

function persist(wsId: string): void {
  const world = load(wsId);
  try {
    localStorage.setItem(keyFor(wsId), JSON.stringify({ v: 1, spaces: world.spaces, pageSpaces: world.pageSpaces }));
  } catch {
    /* storage unavailable — the in-memory registry still works this session */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reactive explicit subspaces, stable snapshot per world mutation. */
export function useSubspaces(wsId: string): Subspace[] {
  return useSyncExternalStore(subscribe, () => load(wsId).spaces, () => []);
}

export function hasExplicitSubspaces(wsId: string): boolean {
  return load(wsId).spaces.length > 0;
}

export function generalSubspace(wsId: string): Subspace {
  return {
    id: GENERAL_SUBSPACE_ID,
    wsId,
    name: 'General',
    createdAt: '',
    ic: 'home',
    c: 'c-blue',
    grp: 'Personal',
    desc: 'Default subspace',
    upd: 'recently',
  };
}

export function getSubspace(wsId: string, id: string): Subspace | null {
  if (id === GENERAL_SUBSPACE_ID) return generalSubspace(wsId);
  return load(wsId).spaces.find((space) => space.id === id) ?? null;
}

export function getPageSubspaceId(wsId: string, pageId: string): string {
  return load(wsId).pageSpaces[pageId] || GENERAL_SUBSPACE_ID;
}

export function assignPageToSubspace(wsId: string, pageId: string, subspaceId: string): void {
  const world = load(wsId);
  world.pageSpaces[pageId] = subspaceId;
  persist(wsId);
}

export function createSubspace(wsId: string, rawName: string, details: SubspaceDetails = {}): Subspace {
  const name = rawName.trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Enter a subspace name');
  if (name.length > 80) throw new Error('Subspace names are limited to 80 characters');
  if (name.toLowerCase() === 'general') throw new Error('General is the built-in subspace name');
  const world = load(wsId);
  if (world.spaces.some((space) => space.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('A subspace with that name already exists');
  }
  const space: Subspace = {
    id: 'sp-' + Math.random().toString(36).slice(2, 9),
    wsId,
    name,
    createdAt: new Date().toISOString(),
    ic: details.ic || 'space_dashboard',
    c: details.c || 'c-blue',
    grp: details.grp || 'Personal',
    desc: details.desc || '',
    upd: 'just now',
  };
  world.spaces = [...world.spaces, space];
  persist(wsId);
  return space;
}

/** Filter a page tree to one subspace. Membership is per page, so if a
    child belongs to another subspace than its parent, it is promoted to
    the nearest visible level instead of showing a foreign parent. */
export function filterTreeForSubspace(nodes: TreeNode[], wsId: string, subspaceId: string): TreeNode[] {
  const walk = (items: TreeNode[]): TreeNode[] => {
    const out: TreeNode[] = [];
    for (const raw of items) {
      const node = normKid(raw);
      const kids = node.kids?.length ? walk(node.kids.map(normKid)) : [];
      if (getPageSubspaceId(wsId, node.id) === subspaceId) {
        out.push({ ...node, ...(kids.length ? { kids } : {}) });
      } else {
        out.push(...kids);
      }
    }
    return out;
  };
  return walk(nodes);
}

export function subspacePath(wsId: string, subspaceId: string): string {
  return `/w/${wsId}/s/${subspaceId}`;
}
