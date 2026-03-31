import { useState, useEffect } from 'react';
import { useCoaStore, mergeAccounts, splitAccount, restoreChild, changeType, addBlankAccount } from '../../store/coaStore';
import MergeModal from '../modals/MergeModal';
import TypeModal from '../modals/TypeModal';
import DiffModal from '../modals/DiffModal';

const SNAP_COLORS = ['var(--accent)', 'var(--green)', 'var(--purple)', 'var(--amber)', 'var(--cyan)'];

function catOf(type: string): string {
  if (['Bank','Accounts Receivable','Other Current Asset','Deferred Expense','Fixed Asset','Other Asset','Unbilled Receivable'].includes(type)) return 'asset';
  if (['Accounts Payable','Other Current Liability','Long Term Liability','Deferred Revenue','Credit Card'].includes(type)) return 'liability';
  if (type === 'Equity') return 'equity';
  if (['Income','Other Income'].includes(type)) return 'income';
  if (['Expense','Other Expense'].includes(type)) return 'expense';
  if (type === 'Cost of Goods Sold') return 'cogs';
  return 'expense';
}

export default function OptimizeStep() {
  const accounts = useCoaStore(s => s.accounts);
  const selectedIds = useCoaStore(s => s.selectedIds);
  const expandedIds = useCoaStore(s => s.expandedIds);
  const toggleSelect = useCoaStore(s => s.toggleSelect);
  const selectAll = useCoaStore(s => s.selectAll);
  const clearSelection = useCoaStore(s => s.clearSelection);
  const toggleExpand = useCoaStore(s => s.toggleExpand);
  const categoryFilter = useCoaStore(s => s.categoryFilter);
  const setCategoryFilter = useCoaStore(s => s.setCategoryFilter);
  const snapshots = useCoaStore(s => s.snapshots);
  const removeSnapshot = useCoaStore(s => s.removeSnapshot);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [mergeOpen, setMergeOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [diffSnapA, setDiffSnapA] = useState(0);
  const [diffSnapB, setDiffSnapB] = useState(1);

  // Listen for topbar compare button
  useEffect(() => {
    const handler = () => {
      if (snapshots.length >= 2) setDiffOpen(true);
    };
    window.addEventListener('open-diff-picker', handler);
    return () => window.removeEventListener('open-diff-picker', handler);
  }, [snapshots.length]);

  const filtered = accounts.filter(a => {
    if (categoryFilter !== 'all' && catOf(a.type) !== categoryFilter) return false;
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (search) {
      const s = search.toLowerCase();
      if (!a.num.toLowerCase().includes(s) && !a.name.toLowerCase().includes(s) && !a.type.toLowerCase().includes(s)) return false;
    }
    return true;
  });

  const totalUA = accounts.reduce((s, a) => s + a.children.length, 0);
  const selArr = accounts.filter(a => selectedIds.has(a.id));

  function handleMerge() {
    if (selArr.length < 2) return;
    setMergeOpen(true);
  }

  function execMerge(targetId: number) {
    const sourceIds = selArr.map(a => a.id).filter(id => id !== targetId);
    mergeAccounts(targetId, sourceIds);
    clearSelection();
    setMergeOpen(false);
  }

  function handleChangeType() {
    if (!selArr.length) return;
    setTypeOpen(true);
  }

  function execType(newType: string) {
    changeType(selArr.map(a => a.id), newType);
    clearSelection();
    setTypeOpen(false);
  }

  const cats = ['all','asset','liability','equity','income','expense','cogs'];
  const catLabels = ['All','Assets','Liabilities','Equity','Income','Expense','COGS'];

  return (
    <>
      {/* Snapshot bar */}
      {snapshots.length > 0 && (
        <div className={`snap-bar${snapshots.length ? ' show' : ''}`}>
          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginRight: 4 }}>Snapshots:</span>
          {snapshots.map((s, i) => (
            <span key={i} className="snap-pill">
              <span className="dot" style={{ background: SNAP_COLORS[i % 5] }}></span>
              {s.name}
              <span className="x" onClick={() => removeSnapshot(i)}>×</span>
            </span>
          ))}
        </div>
      )}

      {/* Toolbar */}
      <div className="coa-toolbar">
        <div className="coa-toolbar-left">
          <input
            type="text"
            className="search-input"
            placeholder="Search accounts..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {cats.map((c, i) => (
            <button
              key={c}
              className={`chip${categoryFilter === c ? ' active' : ''}`}
              onClick={() => setCategoryFilter(c)}
            >
              {catLabels[i]}
            </button>
          ))}
          <select
            className="fsel"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="dormant">Dormant</option>
            <option value="merged">Merged</option>
            <option value="new">New</option>
          </select>
        </div>
        <div className="coa-toolbar-right">
          <button className="btn btn-sm" onClick={addBlankAccount}>+ Add Account</button>
        </div>
      </div>

      {/* Table */}
      <div className="coa-table-wrap">
        <table className="coa">
          <thead>
            <tr>
              <th style={{ width: 30 }}>
                <input
                  type="checkbox"
                  className="row-check"
                  checked={selectedIds.size > 0 && selectedIds.size === accounts.length}
                  onChange={e => e.target.checked ? selectAll() : clearSelection()}
                />
              </th>
              <th style={{ width: 24 }}></th>
              <th>Acct #</th>
              <th>Account Name</th>
              <th>Type</th>
              <th>Subaccount Of</th>
              <th>Summary</th>
              <th>Subsidiary</th>
              <th>Status</th>
              <th>#UA</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(a => {
              const ex = expandedIds.has(a.id);
              const ck = selectedIds.has(a.id);
              const hm = a.children.some(c => c.merged);
              const cat = catOf(a.type);
              return (
                <>
                  <tr
                    key={a.id}
                    className={`acct-row${ck ? ' selected' : ''}${hm ? ' has-merged' : ''}`}
                  >
                    <td>
                      <input
                        type="checkbox"
                        className="row-check"
                        checked={ck}
                        onChange={() => toggleSelect(a.id)}
                      />
                    </td>
                    <td>
                      {a.children.length > 0 && (
                        <button className={`exp-btn${ex ? ' open' : ''}`} onClick={() => toggleExpand(a.id)}>▶</button>
                      )}
                    </td>
                    <td className="mono" style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{a.num}</td>
                    <td className="acct-name">{a.name}</td>
                    <td><span className={`tbadge ${cat}`}>{a.type}</span></td>
                    <td style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>{a.subOf || '—'}</td>
                    <td>{a.summary && <span className="summary-tag">Summary</span>}</td>
                    <td style={{ fontSize: 11 }}>{a.subsidiary}</td>
                    <td><span className={`status-badge ${a.status}`}>{a.status[0].toUpperCase() + a.status.slice(1)}</span></td>
                    <td><span className="ua-badge">{a.children.length}</span></td>
                    <td>
                      {hm && (
                        <span className="action-link split" onClick={() => splitAccount(a.id)}>⑂ Split</span>
                      )}
                    </td>
                  </tr>
                  {a.children.length > 0 && (
                    <tr key={`sub-${a.id}`} className={`sub-container${ex ? ' open' : ''}`}>
                      <td colSpan={11}>
                        <table className="sub-table">
                          <thead>
                            <tr>
                              <th>Code</th><th>Name</th><th>Type</th>
                              <th>Status</th><th>Company</th><th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {a.children.map((c, ci) => (
                              <tr key={ci}>
                                <td><span className="sub-code">{c.code}</span></td>
                                <td style={{ color: 'var(--text-secondary)' }}>{c.name}</td>
                                <td>{c.type}</td>
                                <td><span className={`status-badge ${c.status.toLowerCase()}`}>{c.status}</span></td>
                                <td style={{ fontSize: '10.5px' }}>{c.company}</td>
                                <td>
                                  {c.merged && (
                                    <span className="action-link restore" onClick={() => restoreChild(a.id, ci)}>↩ Restore</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="table-footer">
        <span>Showing {filtered.length} of {accounts.length} consolidated accounts · {totalUA} underlying accounts</span>
        <span>Parents first — children follow in hierarchy order</span>
      </div>

      {/* FAB */}
      {selectedIds.size >= 2 && (
        <div className="fab show">
          <span className="fab-count">{selectedIds.size} selected</span>
          <button className="btn btn-accent btn-sm" onClick={handleMerge}>⛙ Merge</button>
          <button className="btn btn-sm" onClick={handleChangeType}>⇄ Change Type</button>
          <button className="btn btn-sm" onClick={clearSelection}>✕ Clear</button>
        </div>
      )}

      {/* Modals */}
      {mergeOpen && (
        <MergeModal
          selected={selArr}
          onMerge={execMerge}
          onClose={() => setMergeOpen(false)}
        />
      )}
      {typeOpen && (
        <TypeModal
          selected={selArr}
          onApply={execType}
          onClose={() => setTypeOpen(false)}
        />
      )}
      {diffOpen && snapshots.length >= 2 && (
        <DiffModal
          snapshots={snapshots}
          snapA={diffSnapA}
          snapB={diffSnapB}
          onChangeA={setDiffSnapA}
          onChangeB={setDiffSnapB}
          onClose={() => setDiffOpen(false)}
        />
      )}
    </>
  );
}
