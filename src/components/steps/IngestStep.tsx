import { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { useCoaStore } from '../../store/coaStore';
import { detectColumns, normalizeRow, processChunked } from '../../lib/utils/columnMapping';
import { consolidateAccounts } from '../../lib/utils/consolidation';
import { computeDiagnostics } from '../../lib/utils/diagnostics';
import { parsePdfOrImage } from '../../lib/claude';
import type { RawAccount } from '../../types';

function fileIconClass(ext: string): string {
  if (['csv', 'tsv', 'txt'].includes(ext)) return 'csv';
  if (['xlsx', 'xls'].includes(ext)) return 'xlsx';
  if (ext === 'pdf') return 'pdf';
  return 'img';
}

function formatSize(bytes: number): string {
  return bytes > 1048576
    ? (bytes / 1048576).toFixed(1) + 'MB'
    : (bytes / 1024).toFixed(0) + 'KB';
}

export default function IngestStep() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragover, setDragover] = useState(false);
  const [running, setRunning] = useState(false);
  const [runMsg, setRunMsg] = useState('');

  const uploadedFiles = useCoaStore(s => s.uploadedFiles);
  const addFiles = useCoaStore(s => s.addFiles);
  const removeFile = useCoaStore(s => s.removeFile);
  const updateFileStatus = useCoaStore(s => s.updateFileStatus);
  const appendRawAccounts = useCoaStore(s => s.appendRawAccounts);
  const rawAccounts = useCoaStore(s => s.rawAccounts);
  const setAccounts = useCoaStore(s => s.setAccounts);
  const setDiagResults = useCoaStore(s => s.setDiagResults);
  const setStep = useCoaStore(s => s.setStep);
  const settings = useCoaStore(s => s.settings);

  const canRun = uploadedFiles.some(f => f.parsed && !f.error && f.rowCount > 0);

  function handleFiles(files: FileList | File[]) {
    const arr = [...files];
    addFiles(arr);
    // Start parsing immediately
    const startIdx = uploadedFiles.length;
    arr.forEach((file, i) => {
      const idx = startIdx + i;
      setTimeout(() => parseFile(file, idx), 0);
    });
  }

  function parseFile(file: File, index: number) {
    updateFileStatus(index, { parsing: true, statusCls: 'processing', statusText: 'Parsing...' });
    const ext = file.name.split('.').pop()?.toLowerCase() || '';

    if (['csv', 'tsv', 'txt'].includes(ext)) {
      parseCSV(file, index);
    } else if (['xlsx', 'xls'].includes(ext)) {
      parseXLSX(file, index);
    } else if (['pdf', 'png', 'jpg', 'jpeg', 'gif'].includes(ext)) {
      // AI parse — needs API key
      if (!settings.claudeApiKey) {
        updateFileStatus(index, {
          parsed: true, parsing: false,
          statusCls: 'error',
          statusText: '⚠ Set Claude API key in Settings',
          error: 'Claude API key required for PDF/image parsing',
        });
      } else {
        aiParseFile(file, index);
      }
    } else {
      updateFileStatus(index, {
        parsed: true, parsing: false,
        statusCls: 'error', statusText: '⚠ Unsupported',
        error: 'Unsupported file type',
      });
    }
  }

  function parseCSV(file: File, index: number) {
    const chunkRows: RawAccount[] = [];
    let colMap: Record<string, string> | null = null;
    let total = 0;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Papa as any).parse(file, {
      header: true,
      skipEmptyLines: true,
      chunk(results: { data: Record<string, unknown>[]; meta: { fields?: string[] } }) {
        if (!colMap && results.meta?.fields) {
          colMap = detectColumns(results.meta.fields);
        }
        results.data.forEach(row => {
          const n = normalizeRow(row, colMap || {});
          if (n) { chunkRows.push(n); total++; }
        });
        updateFileStatus(index, { statusText: `Parsing… ${total} rows` });
      },
      complete() {
        appendRawAccounts(chunkRows);
        updateFileStatus(index, {
          parsed: true, parsing: false, rowCount: chunkRows.length,
          statusCls: 'done', statusText: `✓ ${chunkRows.length.toLocaleString()} rows`,
        });
      },
      error(err: Error) {
        updateFileStatus(index, {
          parsed: true, parsing: false,
          statusCls: 'error', statusText: '⚠ Parse error', error: err.message,
        });
      },
    });
  }

  function parseXLSX(file: File, index: number) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target!.result, { type: 'array', cellDates: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: false, defval: '' });
        if (!jsonRows.length) throw new Error('Sheet appears empty');

        const colMap = detectColumns(Object.keys(jsonRows[0]));
        updateFileStatus(index, { statusText: `Mapping ${jsonRows.length.toLocaleString()} rows…` });

        processChunked(
          jsonRows, colMap, 2000, normalizeRow,
          (normalized) => {
            appendRawAccounts(normalized);
            updateFileStatus(index, {
              parsed: true, parsing: false, rowCount: normalized.length,
              statusCls: 'done', statusText: `✓ ${normalized.length.toLocaleString()} rows`,
            });
          },
          (done, total) => {
            updateFileStatus(index, { statusText: `Parsing… ${done}/${total}` });
          }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        updateFileStatus(index, {
          parsed: true, parsing: false,
          statusCls: 'error', statusText: `⚠ ${msg.slice(0, 30)}`, error: msg,
        });
      }
    };
    reader.readAsArrayBuffer(file);
  }

  async function aiParseFile(file: File, index: number) {
    try {
      updateFileStatus(index, { statusText: 'AI parsing…' });
      const rows = await parsePdfOrImage(file, settings.claudeApiKey, (msg) => {
        updateFileStatus(index, { statusText: msg });
      });
      appendRawAccounts(rows);
      updateFileStatus(index, {
        parsed: true, parsing: false, rowCount: rows.length,
        statusCls: 'done', statusText: `✓ ${rows.length.toLocaleString()} rows (AI)`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      updateFileStatus(index, {
        parsed: true, parsing: false,
        statusCls: 'error', statusText: `⚠ AI parse failed`, error: msg,
      });
    }
  }

  async function runDiagnostics() {
    const rows = rawAccounts;
    if (!rows.length) {
      // Demo mode — switch tab without real data
      setStep(1);
      return;
    }
    setRunning(true);
    setRunMsg('Computing diagnostics…');
    try {
      await new Promise(resolve => setTimeout(resolve, 50));
      const diag = computeDiagnostics(rows);
      setDiagResults(diag);
      setRunMsg('Consolidating accounts…');
      await new Promise(resolve => setTimeout(resolve, 50));
      const consolidated = consolidateAccounts(rows);
      setAccounts(consolidated);
      setStep(1);
    } catch (err) {
      console.error(err);
      alert('Error during analysis: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setRunning(false);
      setRunMsg('');
    }
  }

  return (
    <>
      <div className="section-title">Ingest Legacy CoA Files</div>
      <div className="section-sub">
        Upload flat-file chart of accounts exports, trial balances, and supporting documents.
        Claude AI handles PDF and image parsing automatically.
      </div>

      <div
        className={`upload-area${dragover ? ' dragover' : ''}`}
        onClick={() => fileInputRef.current?.click()}
        onDragEnter={e => { e.preventDefault(); setDragover(true); }}
        onDragOver={e => { e.preventDefault(); setDragover(true); }}
        onDragLeave={e => { e.preventDefault(); setDragover(false); }}
        onDrop={e => {
          e.preventDefault();
          setDragover(false);
          if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          style={{ display: 'none' }}
          multiple
          accept=".csv,.xlsx,.xls,.pdf,.png,.jpg,.txt"
          onChange={e => {
            if (e.target.files?.length) { handleFiles(e.target.files); e.target.value = ''; }
          }}
        />
        <div className="upload-icon">
          <svg viewBox="0 0 24 24" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
        </div>
        <div className="upload-title">Drop files here or click to browse</div>
        <div className="upload-sub">
          Upload legacy CoA exports, trial balance files, and scanned GL documents.<br/>
          <strong>Claude AI</strong> extracts account data from PDFs and images.
        </div>
        <div className="upload-formats">
          {['.csv', '.xlsx', '.pdf', '.png', '.txt'].map(f => (
            <span key={f} className="format-tag">{f}</span>
          ))}
        </div>
      </div>

      <div className="file-queue">
        {uploadedFiles.map((f, i) => (
          <div key={i} className="file-item">
            <div className={`file-icon-sm ${fileIconClass(f.ext)}`}>{f.ext.toUpperCase()}</div>
            <div className="file-info">
              <div className="file-name">{f.name}</div>
              <div className="file-meta">{formatSize(f.size)}{f.error ? ` — ${f.error}` : ''}</div>
            </div>
            <span className={`file-status ${f.statusCls}`}>{f.statusText}</span>
            <button className="file-remove" onClick={() => removeFile(i)}>×</button>
          </div>
        ))}
      </div>

      <div className="run-wrap">
        {running && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{runMsg}</span>}
        <button
          className="btn btn-accent"
          disabled={!canRun && rawAccounts.length === 0}
          onClick={runDiagnostics}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polygon points="5 3 19 12 5 21 5 3"/>
          </svg>
          {running ? 'Running…' : 'Run Diagnostic Engine'}
        </button>
      </div>
    </>
  );
}
