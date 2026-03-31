import { useCoaStore } from '../../store/coaStore';
import { buildRows, downloadCSV, runValidation, escCSV } from '../../lib/utils/csvExport';

export default function ExportStep() {
  const accounts = useCoaStore(s => s.accounts);
  const exportConfig = useCoaStore(s => s.exportConfig);
  const setExportConfig = useCoaStore(s => s.setExportConfig);

  const rows = buildRows(accounts, exportConfig);
  const preview = rows.slice(0, 7);
  const val = runValidation(accounts, exportConfig);

  const checks: Array<{ id: keyof typeof val; label: string; subLabel: string }> = [
    { id: 'uniqueNums', label: 'Account numbers unique', subLabel: 'no duplicates' },
    { id: 'parentsOrdered', label: 'Parents ordered first', subLabel: 'all summary accounts precede children' },
    { id: 'typesValid', label: 'Account types valid', subLabel: "all match NetSuite's type list" },
    { id: 'subOfValid', label: 'Subaccount refs valid', subLabel: '"[Number] [Name]" format' },
    { id: 'nameLengthOk', label: 'Name length OK', subLabel: 'all under 60 characters' },
    { id: 'subsidiaryMapped', label: 'Subsidiary mapping', subLabel: 'required for OneWorld only' },
  ];

  return (
    <>
      <div className="section-title">Export to NetSuite</div>
      <div className="section-sub">
        Generate a CSV file formatted to NetSuite's Chart of Accounts Import Assistant specifications.
      </div>

      <div className="export-grid">
        {/* Left: configuration */}
        <div className="export-card">
          <h3>Export Configuration</h3>
          <p>Configure the output to match your NetSuite environment.</p>

          <label className="export-opt">
            <input
              type="radio"
              name="expType"
              value="standard"
              checked={exportConfig.mode === 'standard'}
              onChange={() => setExportConfig({ mode: 'standard' })}
            />
            <div>
              <div className="export-opt-label">Standard (Single Subsidiary)</div>
              <div className="export-opt-desc">No subsidiary column.</div>
            </div>
          </label>
          <label className="export-opt">
            <input
              type="radio"
              name="expType"
              value="oneworld"
              checked={exportConfig.mode === 'oneworld'}
              onChange={() => setExportConfig({ mode: 'oneworld' })}
            />
            <div>
              <div className="export-opt-label">OneWorld (Multi-Subsidiary)</div>
              <div className="export-opt-desc">Includes Subsidiary and Include Children columns.</div>
            </div>
          </label>

          <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Include Fields</div>
            {([
              ['includeExtId', 'External ID'],
              ['includeNum', 'Account Number'],
              ['includeName', 'Account Name'],
              ['includeType', 'Account Type'],
              ['includeSub', 'Subaccount Of'],
              ['includeSum', 'Summary'],
              ['includeDesc', 'Description'],
              ['includeCur', 'Currency'],
              ['includeElim', 'Eliminate IC Transactions'],
            ] as const).map(([key, label]) => (
              <label key={key} className="chk-row">
                <input
                  type="checkbox"
                  checked={exportConfig[key]}
                  onChange={e => setExportConfig({ [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        {/* Right: validation + preview */}
        <div className="export-card">
          <h3>Pre-Export Validation</h3>
          <p>Checks against NetSuite import requirements.</p>

          {checks.map(c => (
            <div key={c.id} className="val-item">
              <div className={`val-icon ${val[c.id] ? 'pass' : 'warn'}`}>{val[c.id] ? '✓' : '!'}</div>
              <div className="val-text">
                <strong>{c.label}</strong> — {c.subLabel}
              </div>
            </div>
          ))}

          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>CSV Preview</div>
            <div className="csv-preview">
              {preview.map((row, i) => (
                <div key={i} className={i === 0 ? 'hl' : 'dl'}>
                  {row.map(escCSV).join(',')}
                </div>
              ))}
              {rows.length > 7 && (
                <div style={{ color: 'var(--text-muted)' }}>... {rows.length - 7} more rows</div>
              )}
            </div>
          </div>

          <div className="export-btn-row">
            <button
              className="btn btn-green"
              style={{ flex: 1 }}
              onClick={() => downloadCSV(accounts, exportConfig)}
            >
              ↓ Download NetSuite CSV
            </button>
            <button className="btn" onClick={() => downloadCSV(accounts, exportConfig, true)}>
              Parents Only
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
