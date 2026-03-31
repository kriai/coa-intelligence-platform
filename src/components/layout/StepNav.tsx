import { useCoaStore } from '../../store/coaStore';

const STEPS = ['Ingest Files', 'Diagnostics', 'Optimized CoA', 'Export'];

export default function StepNav() {
  const currentStep = useCoaStore(s => s.currentStep);
  const setStep = useCoaStore(s => s.setStep);

  return (
    <div className="step-nav">
      {STEPS.map((label, i) => (
        <>
          <button
            key={i}
            className={`step-tab${currentStep === i ? ' active' : ''}${i < currentStep ? ' done' : ''}`}
            onClick={() => setStep(i)}
          >
            <span className="step-num">{i + 1}</span>
            {label}
          </button>
          {i < STEPS.length - 1 && <span key={`c${i}`} className="step-chevron">›</span>}
        </>
      ))}
    </div>
  );
}
