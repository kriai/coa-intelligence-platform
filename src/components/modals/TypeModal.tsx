import { useState } from 'react';
import type { ConsolidatedAccount } from '../../types';
import { NS_TYPES } from '../../types';

interface Props {
  selected: ConsolidatedAccount[];
  onApply: (newType: string) => void;
  onClose: () => void;
}

export default function TypeModal({ selected, onApply, onClose }: Props) {
  const [newType, setNewType] = useState<string>(NS_TYPES[0]);

  return (
    <div className="modal-overlay show">
      <div className="modal">
        <div className="modal-hd">
          <h2>Change Account Type</h2>
          <p>Select a new NetSuite account type for the selected accounts.</p>
        </div>
        <div className="modal-bd">
          <div style={{ marginBottom: 12 }}>
            {selected.map(a => (
              <div key={a.id} style={{ fontSize: 12, padding: '3px 0', color: 'var(--text-secondary)' }}>
                {a.num} — {a.name} <span style={{ color: 'var(--text-muted)' }}>({a.type})</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 14 }}>
            <label style={{ fontSize: 12, fontWeight: 500, display: 'block', marginBottom: 5 }}>
              New Account Type
            </label>
            <select
              className="type-sel"
              value={newType}
              onChange={e => setNewType(e.target.value)}
            >
              {NS_TYPES.map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <div className="modal-ft">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-accent" onClick={() => onApply(newType)}>Apply</button>
        </div>
      </div>
    </div>
  );
}
