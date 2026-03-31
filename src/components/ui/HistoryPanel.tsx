import { useCoaStore } from '../../store/coaStore';

export default function HistoryPanel() {
  const history = useCoaStore(s => s.history);
  const historyPanelOpen = useCoaStore(s => s.historyPanelOpen);
  const toggleHistoryPanel = useCoaStore(s => s.toggleHistoryPanel);
  const undoHistory = useCoaStore(s => s.undoHistory);

  return (
    <div className={`hist-panel${historyPanelOpen ? ' open' : ''}`}>
      <div className="hist-hd">
        <h3>Action History</h3>
        <button className="btn btn-xs" onClick={toggleHistoryPanel}>✕</button>
      </div>
      <div className="hist-list">
        {history.length === 0 ? (
          <div className="empty-msg">No actions yet</div>
        ) : history.map((h, i) => (
          <div key={h.id} className="hist-item">
            <div className={`hdot ${h.type}`}></div>
            <div className="hinfo">
              <div className="haction">{h.type[0].toUpperCase() + h.type.slice(1)}</div>
              <div className="hdetail">{h.desc}</div>
              <div className="htime">{h.time}</div>
              <span className="hundo" onClick={() => undoHistory(i)}>↩ Undo</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
