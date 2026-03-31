import { useState } from 'react';
import type { Snapshot, ConsolidatedAccount } from '../../types';

interface Props {
  snapshots: Snapshot[];
  snapA: number;
  snapB: number;
  onChangeA: (i: number) => void;
  onChangeB: (i: number) => void;
  onClose: () => void;
}

type DiffRow = {
  cls: string;
  tag: string;
  num: string;
  name: string;
  type: string;
  status: string;
  detail: string;
};

function computeDiff(sA: ConsolidatedAccount[], sB: ConsolidatedAccount[]): {
  rows: DiffRow[];
  added: number;
  removed: number;
  changed: number;
  unchanged: number;
} {
  const mA = new Map(sA.map(a => [a.num, a]));
  const mB = new Map(sB.map(a => [a.num, a]));
  const all = new Set([...mA.keys(), ...mB.keys()]);
  let added = 0, removed = 0, changed = 0, unchanged = 0;
  const rows: DiffRow[] = [];

  all.forEach(n => {
    const a = mA.get(n), b = mB.get(n);
    if (!a && b) {
      added++;
      rows.push({ cls: 'da', tag: 'added', num: b.num, name: b.name, type: b.type, status: b.status, detail: 'New account' });
    } else if (a && !b) {
      removed++;
      rows.push({ cls: 'dr', tag: 'removed', num: a.num, name: a.name, type: a.type, status: a.status, detail: 'Removed' });
    } else if (a && b) {
      const dx: string[] = [];
      if (a.type !== b.type) dx.push(`Type: ${a.type} → ${b.type}`);
      if (a.status !== b.status) dx.push(`Status: ${a.status} → ${b.status}`);
      if (a.children.length !== b.children.length) dx.push(`UA: ${a.children.length} → ${b.children.length}`);
      if (a.name !== b.name) dx.push('Name changed');
      if (dx.length) {
        changed++;
        rows.push({ cls: 'dc', tag: 'changed', num: b.num, name: b.name, type: b.type, status: b.status, detail: dx.join(' · ') });
      } else {
        unchanged++;
        rows.push({ cls: '', tag: 'unchanged', num: a.num, name: a.name, type: a.type, status: a.status, detail: '—' });
      }
    }
  });

  const order: Record<string, number> = { added: 0, changed: 1, removed: 2, unchanged: 3 };
  rows.sort((a, b) => order[a.tag] - order[b.tag]);
  return { rows, added, removed, changed, unchanged };
}

export default function DiffModal({ snapshots, snapA, snapB, onChangeA, onChangeB, onClose }: Props) {
  const [picking, setPicking] = useState(true);

  const sA = snapshots[snapA];
  const sB = snapshots[snapB];

  function runDiff() {
    if (snapA === snapB) { alert('Pick two different snapshots'); return; }
    setPicking(false);
  }

  if (picking) {
    return (
      <div className="modal-overlay show">
        <div className="modal">
          <div className="modal-hd">
            <h2>Compare Versions</h2>
            <p>Select two snapshots to compare.</p>
          </div>
          <div className="modal-bd">
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 12, fontWeight: 500, display: 'block', marginBottom: 5 }}>Version A (baseline)</label>
              <select className="type-sel" value={snapA} onChange={e => onChangeA(+e.target.value)}>
                {snapshots.map((s, i) => <option key={i} value={i}>{s.name} ({s.data.length} accts)</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, display: 'block', marginBottom: 5 }}>Version B (compare to)</label>
              <select className="type-sel" value={snapB} onChange={e => onChangeB(+e.target.value)}>
                {snapshots.map((s, i) => <option key={i} value={i}>{s.name} ({s.data.length} accts)</option>)}
              </select>
            </div>
          </div>
          <div className="modal-ft">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn btn-accent" onClick={runDiff}>Compare</button>
          </div>
        </div>
      </div>
    );
  }

  const { rows, added, removed, changed, unchanged } = computeDiff(sA.data, sB.data);

  return (
    <div className="diff-overlay show">
      <div className="diff-panel">
        <div className="diff-hd">
          <h2>{sA.name} → {sB.name}</h2>
          <button className="btn btn-sm" onClick={onClose}>✕ Close</button>
        </div>
        <div className="diff-stats">
          <div><strong>{sA.data.length}</strong> in {sA.name}</div>
          <div><strong>{sB.data.length}</strong> in {sB.name}</div>
          <div><span className="ng">+{added}</span> added</div>
          <div><span className="nr">-{removed}</span> removed</div>
          <div><span className="na">{changed}</span> changed</div>
          <div>{unchanged} unchanged</div>
        </div>
        <div className="diff-body">
          <table className="dtab">
            <thead>
              <tr><th></th><th>Acct #</th><th>Name</th><th>Type</th><th>Status</th><th>Change Detail</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={r.cls}>
                  <td><span className={`dtag ${r.tag}`}>{r.tag}</span></td>
                  <td className="mono">{r.num}</td>
                  <td>{r.name}</td>
                  <td style={{ fontSize: 11 }}>{r.type}</td>
                  <td><span className={`status-badge ${r.status}`}>{r.status[0].toUpperCase() + r.status.slice(1)}</span></td>
                  <td style={{ fontSize: 11, color: 'var(--text-muted)', maxWidth: 280, whiteSpace: 'normal' }}>{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
