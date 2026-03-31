import { useState, useEffect } from 'react';
import { useCoaStore } from './store/coaStore';
import { loadSession } from './lib/supabase';
import Topbar from './components/layout/Topbar';
import StepNav from './components/layout/StepNav';
import IngestStep from './components/steps/IngestStep';
import DiagnosticsStep from './components/steps/DiagnosticsStep';
import OptimizeStep from './components/steps/OptimizeStep';
import ExportStep from './components/steps/ExportStep';
import HistoryPanel from './components/ui/HistoryPanel';
import SettingsModal from './components/modals/SettingsModal';

export default function App() {
  const currentStep = useCoaStore(s => s.currentStep);
  const sessionId = useCoaStore(s => s.sessionId);
  const setAccounts = useCoaStore(s => s.setAccounts);
  const setSnapshots = useCoaStore(s => s.setSnapshots);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Reload session from Supabase on startup
  useEffect(() => {
    loadSession(sessionId).then(session => {
      if (!session) return;
      if (session.accounts?.length) setAccounts(session.accounts);
      if (session.snapshots?.length) setSnapshots(session.snapshots);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <Topbar onSettings={() => setSettingsOpen(true)} />
      <StepNav />
      <div className={`panel${currentStep === 0 ? ' active' : ''}`}>
        <IngestStep />
      </div>
      <div className={`panel${currentStep === 1 ? ' active' : ''}`}>
        <DiagnosticsStep />
      </div>
      <div className={`panel${currentStep === 2 ? ' active' : ''}`} style={{ padding: 0 }}>
        <OptimizeStep />
      </div>
      <div className={`panel${currentStep === 3 ? ' active' : ''}`}>
        <ExportStep />
      </div>
      <HistoryPanel />
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
    </>
  );
}
