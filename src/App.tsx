import { useState } from 'react';
import { useCoaStore } from './store/coaStore';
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
  const [settingsOpen, setSettingsOpen] = useState(false);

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
