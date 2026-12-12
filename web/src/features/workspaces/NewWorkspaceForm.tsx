/* ============================================================
   NewWorkspaceForm.tsx — the "New workspace" modal.
   Markup copied 1:1 from the prototype's openNewWsForm():
     veil → modal → m-head / m-lbl / m-field / ic-grid / col-row /
     m-act (Cancel + Create workspace, disabled until a name).
   NEW on top of the prototype (user request): the GROUP picker —
   a segmented control (Study / Career / Personal, the home page's
   groups) so new workspaces land in the right section instead of
   everything piling up in Personal.

   Rendered ONCE in App (like <Toasts/>); any component opens it
   through the useNewWsForm store — home buttons, the workspace
   switcher dropdowns, the Create menu.
   ============================================================ */
import { useEffect, useRef, useState } from 'react';
import { HOME_GROUPS, WS_COLORS, WS_ICONS } from '../../lib/mockData';
import type { WsColor } from '../../types';
import { useCreateWorkspace } from './queries';
import { useNewWsForm } from './newWsStore';

export function NewWorkspaceForm() {
  const open = useNewWsForm((s) => s.open);
  const close = useNewWsForm((s) => s.close);
  const create = useCreateWorkspace();

  /* the form draft — defaults match the prototype's wsDraft */
  const [name, setName] = useState('');
  const [grp, setGrp] = useState('Personal');
  const [ic, setIc] = useState('menu_book');
  const [c, setC] = useState<WsColor>('c-blue');
  const [desc, setDesc] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);

  /* reset the draft every time the form opens, like openNewWsForm() */
  useEffect(() => {
    if (!open) return;
    setName('');
    setGrp('Personal');
    setIc('menu_book');
    setC('c-blue');
    setDesc('');
    setTimeout(() => nameRef.current?.focus(), 30);
  }, [open]);

  /* Escape closes (prototype: global keydown → closeVeil) */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (!open) return null;

  const canCreate = name.trim().length > 0;

  const submit = () => {
    if (!canCreate || create.isPending) return;
    create.mutate({ n: name.trim(), ic, c, grp, desc: desc.trim() });
  };

  return (
    <div
      className="veil on"
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div className="modal">
        <div className="m-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--link)' }}>create_new_folder</span>
          <b>New workspace</b>
          <button className="icon-btn" data-tip="Close" onClick={close}>
            <span className="msr">close</span>
          </button>
        </div>

        <div className="m-lbl">Name</div>
        <div className="m-field">
          <input
            ref={nameRef}
            placeholder="e.g. Thesis, Guitar practice, Japan trip"
            maxLength={48}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
          />
        </div>

        {/* NEW: group picker — which home-page section the workspace lands in */}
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
            placeholder="What lives in this workspace?"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </div>

        <div className="m-act">
          <button className="btn-sub" type="button" onClick={close}>Cancel</button>
          <button className="btn-pri" type="button" disabled={!canCreate} onClick={submit}>
            <span className="msr">add</span>Create workspace
          </button>
        </div>
      </div>
    </div>
  );
}
