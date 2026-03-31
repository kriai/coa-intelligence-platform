import { useState } from 'react';
import type { ConsolidatedAccount } from '../../types';

interface Props {
  selected: ConsolidatedAccount[];
  onMerge: (targetId: number) => void;
  onClose: () => void;
}

export default function MergeModal({ selected, onMerge, onClose }: Props) {
  const [targetId, setTargetId] = useState(selected[0]?.id ?? 0);

  return (
    <div className="modal-overlay show">
      <div className="modal">
        <div className="modal-hd">
          <h2>Merge Accounts</h2>
          <p>Combine selected accounts into a single primary account. The others will be merged in, consolidating their details.</p>
        </div>
        <div className="modal-bd">
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: 12 }}>
            Choose one account as the primary. The others will be merged into it.
          </div>
          {selected.map((a) => (
            <div
              key={a.id}
              className={`merge-opt${a.id === targetId ? ' sel' : ''}`}
              onClick={() => setTargetId(a.id)}
            >
              <input
                type="radio"
                name="mt"
                value={a.id}
                checked={a.id === targetId}
                onChange={() => setTargetId(a.id)}
              />
              <div>
                <div className="merge-opt-name">{a.num} — {a.name}</div>
                <div className="merge-opt-det">{a.type} · {a.children.length} underlying · {a.subsidiary}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="modal-ft">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-accent" onClick={() => onMerge(targetId)}>Merge</button>
        </div>
      </div>
    </div>
  );
}
