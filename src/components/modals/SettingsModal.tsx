import { useState } from 'react';
import { useCoaStore } from '../../store/coaStore';
import { isSupabaseConfigured } from '../../lib/supabase';

interface Props {
  onClose: () => void;
}

export default function SettingsModal({ onClose }: Props) {
  const settings = useCoaStore(s => s.settings);
  const updateSettings = useCoaStore(s => s.updateSettings);
  const sessionId = useCoaStore(s => s.sessionId);

  const [apiKey, setApiKey] = useState(settings.claudeApiKey);
  const [saved, setSaved] = useState(false);

  function handleSave() {
    updateSettings({ claudeApiKey: apiKey });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function copySession() {
    navigator.clipboard.writeText(sessionId).catch(() => {});
  }

  const supabaseOk = isSupabaseConfigured();

  return (
    <div className="modal-overlay show" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-hd">
          <h2>Settings</h2>
          <p>Configure AI and session options.</p>
        </div>
        <div className="modal-bd">
          <div className="settings-field">
            <label>Claude API Key</label>
            <input
              type="password"
              className="settings-input"
              value={apiKey}
              onChange={e => setApiKey(e.target.value)}
              placeholder="sk-ant-api03-..."
              autoComplete="off"
            />
            <div className="settings-hint">
              Used for AI-powered PDF parsing, smart consolidation, and fix suggestions.
              Your key is stored only in this browser's localStorage — never sent to any server.
            </div>
          </div>

          <div className="settings-field">
            <label>Session ID</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <code style={{ fontSize: 10, color: 'var(--text-muted)', flex: 1, overflowX: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {sessionId}
              </code>
              <button className="btn btn-xs" onClick={copySession}>Copy</button>
            </div>
            <div className="settings-hint">Share this ID to reload your session on another device.</div>
          </div>

          <div className="settings-field">
            <label>Supabase Status</label>
            <div className="status-indicator">
              <span className={`status-dot ${supabaseOk ? 'ok' : 'off'}`}></span>
              {supabaseOk
                ? 'Connected — sessions persisted to database'
                : 'Not configured — add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env'}
            </div>
          </div>
        </div>
        <div className="modal-ft">
          <button className="btn" onClick={onClose}>Close</button>
          <button className="btn btn-accent" onClick={handleSave}>
            {saved ? '✓ Saved' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
