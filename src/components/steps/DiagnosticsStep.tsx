import { useState } from 'react';
import { useCoaStore } from '../../store/coaStore';
import { suggestFixes, smartConsolidate } from '../../lib/claude';
import { consolidateAccounts } from '../../lib/utils/consolidation';

export default function DiagnosticsStep() {
  const diagResults = useCoaStore(s => s.diagResults);
  const aiSuggestions = useCoaStore(s => s.aiSuggestions);
  const setAiSuggestions = useCoaStore(s => s.setAiSuggestions);
  const dismissSuggestion = useCoaStore(s => s.dismissSuggestion);
  const acceptSuggestion = useCoaStore(s => s.acceptSuggestion);
  const setStep = useCoaStore(s => s.setStep);
  const settings = useCoaStore(s => s.settings);
  const accounts = useCoaStore(s => s.accounts);
  const rawAccounts = useCoaStore(s => s.rawAccounts);
  const setAccounts = useCoaStore(s => s.setAccounts);
  const uploadedFiles = useCoaStore(s => s.uploadedFiles);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiMsg, setAiMsg] = useState('');
  const [aiError, setAiError] = useState('');
  const [consolidating, setConsolidating] = useState(false);

  const dr = diagResults;

  async function handleSuggestFixes() {
    if (!settings.claudeApiKey) {
      setAiError('Set your Claude API key in Settings first.');
      return;
    }
    setAiLoading(true);
    setAiError('');
    setAiMsg('');
    try {
      const suggestions = await suggestFixes(accounts, settings.claudeApiKey, setAiMsg);
      setAiSuggestions(suggestions);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiLoading(false);
      setAiMsg('');
    }
  }

  async function handleAIConsolidate() {
    if (!settings.claudeApiKey) {
      setAiError('Set your Claude API key in Settings first.');
      return;
    }
    if (!rawAccounts.length) {
      setAiError('Upload and parse files first.');
      return;
    }
    setConsolidating(true);
    setAiError('');
    try {
      const aiResult = await smartConsolidate(rawAccounts, settings.claudeApiKey, setAiMsg);
      // Merge AI suggestions with rule-based results
      // AI gives us the template; we re-consolidate using those group names
      const ruleBase = consolidateAccounts(rawAccounts);
      // Apply AI names/types where available
      const aiByName = new Map(aiResult.map(a => [a.name?.toLowerCase(), a]));
      const merged = ruleBase.map(a => {
        const aiMatch = aiByName.get(a.name.toLowerCase());
        if (aiMatch) {
          return {
            ...a,
            name: aiMatch.name || a.name,
            type: aiMatch.type || a.type,
            num: aiMatch.num || a.num,
          };
        }
        return a;
      });
      setAccounts(merged);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setConsolidating(false);
      setAiMsg('');
    }
  }

  // Fallback stats for demo mode
  const total = dr?.total ?? 1247;
  const bloatScore = dr?.bloatScore ?? 78;
  const optimizedTarget = dr?.optimizedTarget ?? 279;
  const dims = dr?.foundDims ?? ['Region', 'Product', 'Currency', 'Dept', 'Entity', 'Channel'];
  const reductionPct = dr?.reductionPct ?? 77.6;
  const encCount = dr?.encCount ?? 968;
  const fileCount = uploadedFiles.filter(f => f.parsed && !f.error).length || 4;

  const issues = dr ? [
    { sev: 'high', text: '<strong>Dimensional encoding in account names</strong> — accounts embed Region, Product, Currency directly', count: dr.issues.dimensional },
    { sev: 'high', text: '<strong>Duplicate natural accounts</strong> — identical types differing only by dimensional suffix', count: dr.issues.duplicates },
    { sev: 'med', text: '<strong>Dormant accounts</strong> — no posting activity in 18+ months', count: dr.issues.dormant },
    { sev: 'med', text: '<strong>Orphan parent accounts</strong> — summary accounts with no active children', count: dr.issues.orphans },
    { sev: 'low', text: '<strong>Inconsistent numbering</strong> — gaps within account number ranges', count: dr.issues.gaps },
  ].filter(i => i.count > 0) : [
    { sev: 'high', text: '<strong>Dimensional encoding in account names</strong> — accounts embed Region, Product, Currency directly (e.g. "Revenue-East-ProductA-USD")', count: 487 },
    { sev: 'high', text: '<strong>Duplicate natural accounts</strong> — identical types with only dimensional suffixes', count: 312 },
    { sev: 'med', text: '<strong>Dormant accounts</strong> — no posting activity in 18+ months', count: 94 },
    { sev: 'med', text: '<strong>Orphan parent accounts</strong> — summary accounts with no active children', count: 23 },
    { sev: 'low', text: '<strong>Inconsistent numbering</strong> — gaps and misaligned hierarchy ranges', count: 52 },
  ];

  return (
    <>
      <div className="section-title">CoA Diagnostic Report</div>
      <div className="section-sub">
        Structural analysis of the uploaded chart of accounts. Bloat patterns, dormant accounts, and dimensional encoding detected.
      </div>

      <div className="diag-grid">
        <div className="stat-card">
          <div className="stat-label">Total Accounts</div>
          <div className="stat-value">{total.toLocaleString()}</div>
          <div className="stat-detail">Across {fileCount} uploaded file(s)</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Bloat Score</div>
          <div className="stat-value red">{bloatScore}%</div>
          <div className="stat-detail">{encCount.toLocaleString()} redundant accounts detected</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Optimized Target</div>
          <div className="stat-value green">{optimizedTarget.toLocaleString()}</div>
          <div className="stat-detail">{reductionPct}% reduction possible</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Dimensions Extractable</div>
          <div className="stat-value blue">{dims.length}</div>
          <div className="stat-detail">{dims.join(', ')}</div>
        </div>
      </div>

      <div className="issues-panel">
        <div className="issues-header">
          <span>Structural Issues Detected</span>
          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
            {issues.filter(i => i.count > 0).length} issue types detected
          </span>
        </div>
        {issues.map((issue, i) => (
          <div key={i} className="issue-row">
            <span className={`issue-sev ${issue.sev}`}></span>
            <span className="issue-text" dangerouslySetInnerHTML={{ __html: issue.text }} />
            <span className="issue-count">{issue.count.toLocaleString()}</span>
          </div>
        ))}
      </div>

      {/* AI Suggestions Panel */}
      {aiSuggestions.length > 0 && (
        <div className="ai-panel">
          <div className="ai-panel-header">
            <span>🤖 AI Suggestions ({aiSuggestions.length})</span>
            <button className="btn btn-xs" onClick={() => setAiSuggestions([])}>Dismiss all</button>
          </div>
          {aiSuggestions.map((s, i) => (
            <div key={i} className="ai-suggestion-row">
              <div className="ai-suggestion-content">
                <div className="ai-suggestion-field">{s.field}</div>
                <div className="ai-suggestion-change">
                  <s>{s.current}</s> → <strong>{s.suggested}</strong>
                </div>
                <div className="ai-suggestion-reason">{s.reason}</div>
              </div>
              <div className="ai-suggestion-actions">
                <button className="btn btn-xs btn-accent" onClick={() => acceptSuggestion(i)}>Accept</button>
                <button className="btn btn-xs" onClick={() => dismissSuggestion(i)}>✕</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {aiError && (
        <div style={{ padding: '10px 14px', background: 'var(--red-dim)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--red)', marginBottom: 16 }}>
          {aiError}
        </div>
      )}
      {aiMsg && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>{aiMsg}</div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={handleSuggestFixes} disabled={aiLoading || consolidating}>
            {aiLoading ? '🤖 Analyzing…' : '🤖 Suggest Fixes'}
          </button>
          <button className="btn btn-sm" onClick={handleAIConsolidate} disabled={aiLoading || consolidating || !rawAccounts.length}>
            {consolidating ? '🤖 Re-consolidating…' : '🤖 AI Consolidate'}
          </button>
        </div>
        <button className="btn btn-accent" onClick={() => setStep(2)}>View Optimized CoA →</button>
      </div>
    </>
  );
}
