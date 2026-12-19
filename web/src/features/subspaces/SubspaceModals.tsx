/* ============================================================
   SubspaceModals.tsx — the New subspace form, mirroring the
   New workspace form (name/group/icon/color/description).
   Rendered once in App through subspaceUiStore.
   ============================================================ */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HOME_GROUPS, WS_COLORS, WS_ICONS } from '../../lib/mockData';
import type { WsColor } from '../../types';
import { createSubspace, useSubspaces } from '../../lib/subspaces';
import { toast } from '../../lib/toast';
import { useWorkspaces } from '../workspaces/queries';
import { useSubspaceUi } from './subspaceUiStore';

function NewSubspaceModal({ wsId }: { wsId: string }) {
  const navigate = useNavigate();
  const close = useSubspaceUi((s) => s.closeNewSubspace);
  const { data: workspaces } = useWorkspaces();
  const spaces = useSubspaces(wsId);
  const [name, setName] = useState('');
  const [grp, setGrp] = useState('Personal');
  const [ic, setIc] = useState('menu_book');
  const [c, setC] = useState<WsColor>('c-blue');
  const [desc, setDesc] = useState('');
  const [error, setError] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);

  /* Same draft reset as New workspace. */
  useEffect(() => {
    setName('');
    setGrp('Personal');
    setIc('menu_book');
    setC('c-blue');
    setDesc('');
    setError('');
    const timer = window.setTimeout(() => nameRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [wsId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const canCreate = name.trim().length > 0;

  const submit = () => {
    if (!canCreate) return;
    try {
      const first = spaces.length === 0;
      const space = createSubspace(wsId, name, { grp, ic, c, desc: desc.trim() });
      close();
      navigate(`/w/${wsId}`);
      toast(
        first
          ? `“${space.name}” created — your previous pages are in General, created automatically for you`
          : `Subspace “${space.name}” created`,
        'create_new_folder',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create this subspace');
    }
  };

  return (
    <div className="veil on" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="New subspace">
        <div className="m-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--link)' }}>create_new_folder</span>
          <b>New subspace</b>
          <button className="icon-btn" type="button" data-tip="Close" aria-label="Close" onClick={close}>
            <span className="msr">close</span>
          </button>
        </div>
        <div className="ss-form-context">in {workspaces?.[wsId]?.n ?? 'this workspace'}</div>

        <div className="m-lbl">Name</div>
        <div className="m-field">
          <input
            ref={nameRef}
            placeholder="e.g. Research, Personal, Sprint 1"
            maxLength={48}
            value={name}
            onChange={(e) => { setName(e.target.value); setError(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
          />
        </div>
        {error && <p className="ss-error" role="alert">{error}</p>}

        <div className="m-lbl">Group</div>
        <div className="m-seg">
          {HOME_GROUPS.map((g) => (
            <button key={g} type="button" className={grp === g ? 'on' : ''} onClick={() => setGrp(g)}>
              {g}
            </button>
          ))}
        </div>

        <div className="m-lbl">Icon</div>
        <div className="ic-grid">
          {WS_ICONS.map((i) => (
            <button key={i} type="button" className={'icopt' + (ic === i ? ' on' : '')} onClick={() => setIc(i)}>
              <span className="msr">{i}</span>
            </button>
          ))}
        </div>

        <div className="m-lbl">Color</div>
        <div className="col-row">
          {WS_COLORS.map((col) => (
            <button key={col} type="button" className={'colopt' + (c === col ? ' on' : '')} onClick={() => setC(col)}>
              <span className={'ws-chip ' + col}><span className="msr">star</span></span>
            </button>
          ))}
        </div>

        <div className="m-lbl">
          Description <span className="opt-tag">optional</span>
        </div>
        <div className="m-field">
          <textarea
            rows={2}
            placeholder="What lives in this subspace?"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </div>

        <div className="m-act">
          <button className="btn-sub" type="button" onClick={close}>Cancel</button>
          <button className="btn-pri" type="button" disabled={!canCreate} onClick={submit}>
            <span className="msr">add</span>Create subspace
          </button>
        </div>
      </div>
    </div>
  );
}

export function SubspaceModals() {
  const newSpaceWsId = useSubspaceUi((s) => s.newSpaceWsId);
  return newSpaceWsId ? <NewSubspaceModal wsId={newSpaceWsId} /> : null;
}
