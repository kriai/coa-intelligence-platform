import { useCoaStore } from '../../store/coaStore';

interface TopbarProps {
  onSettings: () => void;
}

export default function Topbar({ onSettings }: TopbarProps) {
  const history = useCoaStore(s => s.history);
  const snapshots = useCoaStore(s => s.snapshots);
  const toggleHistoryPanel = useCoaStore(s => s.toggleHistoryPanel);
  const saveSnapshot = useCoaStore(s => s.saveSnapshot);
  const setStep = useCoaStore(s => s.setStep);

  return (
    <div className="topbar">
      <div className="topbar-left">
        <div className="logo">C</div>
        <div className="logo-text">CoA Intelligence<span>Platform</span></div>
      </div>
      <div className="topbar-right">
        <button className="btn" onClick={onSettings}>⚙ Settings</button>
        <button className="btn" onClick={toggleHistoryPanel}>
          ↺ History{' '}
          <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--text-muted)' }}>
            ({history.length})
          </span>
        </button>
        <button className="btn" onClick={saveSnapshot}>📸 Snapshot</button>
        {snapshots.length >= 2 && (
          <button
            className="btn"
            onClick={() => {
              // Trigger diff from OptimizeStep — dispatch a custom event
              window.dispatchEvent(new CustomEvent('open-diff-picker'));
            }}
          >
            ⇄ Compare
          </button>
        )}
        <button className="btn btn-green" onClick={() => setStep(3)}>↓ Export to NetSuite</button>
      </div>
    </div>
  );
}
